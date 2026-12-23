const crypto = require('node:crypto');
const { Session, Outcome, Link } = require('../model/dmConversation');
const { encryptToken, decryptToken } = require('../utils/dmTokenCrypto');
const provider = require('./instagramLoginProvider');
const studio = require('./dmStudio');
const compose = studio.composeDm;
const hour = 3600000;

function origin() {
  try {
    const url = new URL(process.env.APP_URL || process.env.BASE_URL);
    if (url.protocol === 'https:' && !url.username && !url.password) return url.origin;
  } catch {
    /* no public tracking origin configured */
  }
  return null;
}

async function buttonUrl(account, rule, destination = rule.studio.link, generation) {
  if (!rule.studio.track) return destination;
  if (!origin()) throw new Error('Missing tracking origin');
  const record = await Link.findOneAndUpdate(
    { ownerId: account.ownerId, accountId: account._id, workflowId: rule._id, destination },
    { $setOnInsert: { token: crypto.randomBytes(24).toString('hex') } },
    { upsert: true, new: true },
  );
  return origin() + '/dm/go/' + record.token + (generation ? '?ref=' + generation : '');
}

async function redirect(req, res) {
  res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' });
  const { token } = req.params;
  if (!/^[a-f0-9]{48}$/.test(token)) return res.sendStatus(404);
  const count =
    req.method === 'GET' &&
    !/bot|crawler|spider|facebookexternalhit|preview/i.test(req.get('user-agent') || '') &&
    !/prefetch/i.test(req.get('purpose') || req.get('sec-purpose') || '');
  const record = count
    ? await Link.findOneAndUpdate({ token }, { $inc: { clicks: 1 } })
    : await Link.findOne({ token });
  if (!record || !/^https:\/\//i.test(record.destination)) return res.sendStatus(404);
  if (count && typeof req.query.ref === 'string' && /^[a-f0-9-]{36}$/.test(req.query.ref)) {
    await Session.updateOne(
      {
        generation: req.query.ref,
        accountId: record.accountId,
        ownerId: record.ownerId,
        workflowId: record.workflowId,
        stage: 'done',
      },
      { $set: { clicked: true } },
    );
  }
  res.redirect(302, record.destination);
}

const contact = (account, senderId) => ({
  accountId: account._id,
  ownerId: account.ownerId,
  senderId: String(senderId),
});
async function clear(account, senderId) {
  await Session.deleteOne(contact(account, senderId));
}

async function open(account, rule, senderId, comment) {
  if (!rule.studio || !compose.starter(rule.studio)) return;
  const now = Date.now();
  await Session.findOneAndUpdate(
    contact(account, senderId),
    {
      $set: {
        workflowId: rule._id,
        version: +rule.updatedAt,
        comment,
        stage: 'waiting',
        attempts: 0,
        clicked: false,
        confirmedNonFollower: false,
        openedAt: new Date(now),
        expiresAt: new Date(now + 24 * hour),
        generation: crypto.randomUUID(),
      },
    },
    { upsert: true },
  );
}

// Continue only an explicitly requested exchange. Never interpret an arbitrary
// incoming address, Story reply or delayed initial event as consent.
async function resume(account, data, token) {
  const { senderId, message, timestamp, followup } = data;
  const action = data.postback?.match(/^creatoros:reply:([a-f0-9-]{36}):([01])$/);
  if (data.planned || data.story || data.mention || data.sharedId || (data.postback && !action))
    return data.protectedReply ? { skip: true } : null;
  const fields = contact(account, senderId);
  const session = await Session.findOne({ ...fields, expiresAt: { $gt: new Date() } });
  const value = String(message || '').trim();
  const command = /^(check|yes|skip|email(?:\s+.*)?)$/i.test(value);
  if (action) {
    if (
      session?.generation !== action[1] ||
      session.stage !== 'done' ||
      !account.webhook.subscribedFields.includes('messaging_postbacks')
    )
      return { skip: true };
  } else if (!session || (session.stage === 'done' && !followup))
    return followup || data.protectedReply || (session && command) ? { skip: true } : null;
  if (!action && !followup && !command) return null;
  if (followup ? session.stage !== 'done' || session.generation !== followup : timestamp < +session.openedAt)
    return { skip: true };
  const Model = session.comment ? require('../model/dmCommentTrigger') : require('../model/dmTrigger');
  const rule = await Model.findOne({
    _id: session.workflowId,
    accountId: account._id,
    updatedAt: new Date(session.version),
    ...(session.comment
      ? { ownerId: account.ownerId, status: 'active' }
      : { creatorId: account.ownerId, isActive: true }),
  });
  if (!rule?.studio || studio.blocked(account, rule.studio.kind)) return { skip: true };
  const combined = rule.studio.gate === 'both';
  const options = combined
    ? { ...rule.studio.toObject(), gate: session.stage === 'collecting' ? 'email' : 'follow' }
    : rule.studio;
  const identity = { ...fields, workflowId: rule._id };
  const base = { rule, session, identity };
  if (action) {
    const answer = options.extraButtons?.[Number(action[2])]?.answer;
    if (!answer) return { skip: true };
    return {
      ...base,
      stage: 'button',
      eventId: 'button-' + session.generation + '-' + action[2],
      text: compose(answer, {}),
    };
  }
  if (followup) {
    const index = data.reminder || 0;
    const body = index === 0 ? options.followUp : options.reminders?.[index - 1]?.text;
    if (!body || (options.ifUnclicked && session.clicked)) return { skip: true };
    const outcome = await Outcome.findOne(identity).select('+emailCiphertext');
    const email =
      session.sharedEmail && outcome?.emailCiphertext
        ? JSON.parse(decryptToken(outcome.emailCiphertext)).email
        : '';
    return {
      ...base,
      stage: 'followup',
      text:
        compose.fill(body, session.displayName, email, session.followerCount) + '\nReply STOP to opt out.',
    };
  }

  const skip = /^skip$/i.test(value);
  let email = '',
    profile = {},
    retry = false,
    confirmedNonFollower = session.confirmedNonFollower;
  if (options.gate === 'email' && !skip) {
    email = value.match(/^email\s+([^\s@]+@[^\s@]+\.[^\s@]+)$/i)?.[1] || '';
    retry = !email || email.length > 254 || !require('validator').isEmail(email);
  } else if (options.gate === 'follow' && !skip && !/^check$/i.test(value)) return { skip: true };
  else if (!options.gate && !/^yes$/i.test(value)) return { skip: true };
  if (!retry && (options.personalize || (options.gate === 'follow' && !skip))) {
    profile = await provider.getContact(senderId, token);
  }
  if (options.gate === 'follow' && !skip) {
    retry = profile.is_user_follow_business !== true;
    if (profile.is_user_follow_business === false) confirmedNonFollower = true;
  }
  if (retry) {
    if (session.attempts < (options.retries || 1))
      return {
        ...base,
        stage: 'retry',
        confirmedNonFollower,
        text: compose.retry(options, account.username),
      };
    if (!options.fallback) return { skip: true };
    email = '';
    if (options.personalize && options.gate === 'email') profile = await provider.getContact(senderId, token);
  }
  if (combined && options.gate === 'follow') {
    return {
      ...base,
      stage: 'collecting',
      text: compose.emailRequest(options),
      followed: confirmedNonFollower && profile.is_user_follow_business === true,
    };
  }
  const name = profile.name || profile.username || '';
  const text = compose(compose.fill(rule.responseText, name, email, profile.follower_count), options);
  return {
    ...base,
    stage: 'primary',
    text,
    name,
    email,
    followerCount: profile.follower_count,
    followed: confirmedNonFollower && profile.is_user_follow_business === true,
  };
}

// Same-generation compare-and-set prevents two replies unlocking one offer twice.
function nextState(flow) {
  if (flow.stage === 'collecting') return { attempts: 0, stage: 'collecting' };
  if (flow.stage === 'retry')
    return {
      attempts: flow.session.attempts + 1,
      stage: flow.session.stage === 'collecting' ? 'collecting' : 'retry',
    };
  return { attempts: flow.session.attempts, stage: 'done' };
}

async function claim(flow) {
  if (['button', 'followup'].includes(flow.stage))
    return !!(await Session.exists({
      _id: flow.session.id,
      generation: flow.session.generation,
      stage: 'done',
      ...(flow.stage === 'followup' && flow.rule.studio.ifUnclicked ? { clicked: { $ne: true } } : {}),
    }));
  const { session } = flow;
  return Boolean(
    await Session.findOneAndUpdate(
      {
        _id: session.id,
        generation: session.generation,
        stage: session.stage,
        attempts: session.attempts ? session.attempts : { $in: [null, 0] },
      },
      {
        $set: {
          ...nextState(flow),
          confirmedNonFollower: !!flow.confirmedNonFollower,
          displayName: flow.name || '',
          followerCount: flow.followerCount ?? null,
          sharedEmail: !!flow.email,
        },
      },
    ),
  );
}

async function restore(flow) {
  if (['button', 'followup'].includes(flow.stage)) return;
  const s = flow.session;
  await Session.updateOne(
    {
      _id: s.id,
      generation: s.generation,
      ...nextState(flow),
    },
    {
      $set: {
        stage: s.stage,
        attempts: s.attempts,
        confirmedNonFollower: s.confirmedNonFollower,
        displayName: '',
        sharedEmail: false,
        followerCount: null,
      },
    },
  );
}

async function complete(flow, data, queue) {
  if (!['primary', 'followup', 'collecting'].includes(flow.stage)) return;
  const { rule, email, followed, identity, session } = flow;
  if (email || followed) {
    const captured = email
      ? { emailCiphertext: encryptToken(JSON.stringify({ email })), consentAt: new Date(data.timestamp) }
      : { followedAt: new Date() };
    await Outcome.updateOne(identity, { $set: { ...captured, name: rule.studio.name } }, { upsert: true });
  }
  if (flow.stage === 'collecting') return;
  const reminder = flow.stage === 'primary' ? 0 : (data.reminder || 0) + 1;
  const next = reminder ? rule.studio.reminders?.[reminder - 1] : rule.studio;
  if (rule.studio.followUp && next) {
    const delay = next.minutes * 60000;
    if (Date.now() + delay >= Number(data.timestamp) + 24 * hour) return;
    await Session.updateOne(
      { _id: session.id, generation: session.generation },
      { $set: { expiresAt: new Date(Number(data.timestamp) + 24 * hour) } },
    );
    const eventId = 'followup-' + session.generation + '-' + reminder;
    await queue.add(
      'process-dm',
      {
        eventId,
        senderId: data.senderId,
        recipientId: data.recipientId,
        timestamp: data.timestamp,
        followup: session.generation,
        reminder,
      },
      {
        delay,
        jobId: eventId,
        attempts: 3,
        backoff: { type: 'exponential', delay: 3000 },
        removeOnComplete: 500,
      },
    );
  }
}

// Build tracked URLs only for approved destinations, before claiming delivery.
async function buildPrimary(account, flow) {
  if (flow?.stage !== 'primary') return null;
  const { rule, session } = flow;
  const o = rule.studio;
  if (['image', 'audio', 'video'].includes(o.format)) return { type: o.format, payload: { url: o.asset } };
  if (!o.button && o.format !== 'card') return null;
  const buttons = [];
  if (o.button)
    for (const item of [{ url: o.link, title: o.button }, ...(o.extraButtons || [])]) {
      if (item.answer) {
        buttons.push({
          type: 'postback',
          title: item.title,
          payload: 'creatoros:reply:' + session.generation + ':' + (buttons.length - 1),
        });
        continue;
      }
      const url = await buttonUrl(account, rule, item.url, o.ifUnclicked ? session.generation : null);
      buttons.push({ type: 'web_url', url, title: item.title });
    }
  if (o.format === 'card')
    return {
      type: 'template',
      payload: {
        template_type: 'generic',
        elements: [
          {
            title: o.cardTitle,
            subtitle: rule.responseText,
            image_url: o.asset,
            ...(buttons.length ? { buttons } : {}),
          },
        ],
      },
    };
  if (buttons.length === 1) return { single: buttons[0] };
  return { type: 'template', payload: { template_type: 'button', text: flow.text, buttons } };
}

module.exports = { buildPrimary, origin, buttonUrl, redirect, clear, open, resume, claim, restore, complete };

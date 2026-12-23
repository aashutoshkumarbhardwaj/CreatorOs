// Review and delivery must compose exactly the same single message.
function composeDm(text, options) {
  return [
    text.trim(),
    options.format === 'pdf' && options.asset,
    !options.button && options.link,
    options.follow && 'If this helped, feel free to follow me for more.',
    options.form && 'Want email updates? You can opt in here: ' + options.form,
    'Reply STOP to opt out.',
  ]
    .filter(Boolean)
    .join('\n');
}

// A comment permits one private message. Interactive flows wait for an inbound DM.
composeDm.starter = function (options) {
  const gate = options.gate;
  if (
    !['image', 'audio', 'video', 'card'].includes(options.format) &&
    !gate &&
    !options.followUp &&
    !options.button &&
    !options.personalize
  )
    return '';
  const request =
    gate === 'email'
      ? 'To share your email with this creator for this resource, reply EMAIL followed by your address. Reply SKIP to receive it without sharing.'
      : gate === 'follow' || gate === 'both'
        ? 'Reply CHECK to check your follow status, or SKIP to continue without following.'
        : 'Reply YES to receive it.';
  return [
    options.opening || 'Would you like the details?',
    options.assetText,
    ['image', 'audio', 'video'].includes(options.format) &&
      'You’ll receive a single ' + options.format + ' attachment.',
    request,
    gate === 'both' && 'Next, you can optionally share your email.',
    options.followUp &&
      (options.reminders?.length
        ? 'Continuing includes ' + (1 + options.reminders.length) + ' follow-up messages.'
        : 'Continuing includes one follow-up message.'),
    'Reply STOP to opt out.',
  ]
    .filter(Boolean)
    .join('\n');
};
composeDm.emailRequest = (options) =>
  composeDm.starter({
    gate: 'email',
    opening: options.emailOpening || 'Would you like to share your email?',
  });
composeDm.fill = (text, name, email, followers) =>
  text.replace(/\{\{(name|email|followers)\}\}/gi, (_, key) => {
    if (key.toLowerCase() === 'followers') return Number.isInteger(followers) ? String(followers) : '—';
    return key.toLowerCase() === 'name' ? name || 'there' : email || 'your email';
  });

composeDm.retry = function (options, username) {
  const hint =
    options.gate === 'email'
      ? 'Reply EMAIL followed by a valid address.'
      : 'Visit https://www.instagram.com/' + username + '/ and reply CHECK.';
  return [options.retry || 'Let’s try that again.', hint, 'Reply SKIP to continue or STOP to opt out.'].join(
    '\n',
  );
};
if (typeof module !== 'undefined') module.exports = composeDm;

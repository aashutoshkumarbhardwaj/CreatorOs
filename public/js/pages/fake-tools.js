(function () {
  'use strict';

  const QUALITY_CONFIG = {
    low: { id: 'low', label: 'Low', short: 'Low PNG', scale: 1.0, badge: 'Tiny file size' },
    sd: { id: 'sd', label: 'SD', short: 'SD PNG', scale: 1.6, badge: 'Compact SD' },
    hd: { id: 'hd', label: '2x HD', short: '2x HD PNG', scale: 2.6, badge: 'Print-sharp' },
    full_hd: { id: 'full_hd', label: 'Full HD', short: 'Full HD PNG', scale: 3.6, badge: 'Ultra-sharp 3x' },
  };

  const MODE_META = {
    comment: { title: 'Comment Sticker Builder', tag: 'IG Reel Overlay', dlLabel: 'Download Comment PNG' },
    question: { title: 'Question Box Builder', tag: 'IG Story Q&A', dlLabel: 'Download Question PNG' },
    poll: { title: 'Poll Sticker Builder', tag: 'IG Story Poll', dlLabel: 'Download Poll PNG' },
  };

  const ACCENT_GRADIENTS = {
    instagram: ['#833ab4', '#e1306c', '#f77737'],
    sunset: ['#e1306c', '#f56040', '#fcaf45'],
    blue: ['#3897f0', '#0064e0'],
    emerald: ['#10b981', '#047857'],
  };

  const MAX_AVATAR_BYTES = 8 * 1024 * 1024;
  const AVATAR_SIZE = 256;

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes <= 0) return '—';
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function getInitials(name, fallback) {
    const clean = String(name || '').replace(/^@+/, '').trim();
    if (!clean) return fallback || 'CR';
    const parts = clean.split(/[\s._-]+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return clean.slice(0, 2).toUpperCase();
  }

  function normalizeVotes(options) {
    const list = Array.isArray(options) ? options : [];
    if (!list.length) return [];
    const total = list.reduce((sum, item) => sum + Math.max(0, Number(item.votes) || 0), 0);
    if (total <= 0) {
      const base = Math.floor(100 / list.length);
      return list.map((_, idx) => (idx === 0 ? 100 - base * (list.length - 1) : base));
    }
    const raw = list.map((item) => (Math.max(0, Number(item.votes) || 0) / total) * 100);
    const rounded = raw.map((val) => Math.floor(val));
    let remainder = 100 - rounded.reduce((a, b) => a + b, 0);
    const order = raw
      .map((val, idx) => ({ idx, frac: val - Math.floor(val) }))
      .sort((a, b) => b.frac - a.frac);
    for (let i = 0; i < order.length && remainder > 0; i += 1) {
      rounded[order[i].idx] += 1;
      remainder -= 1;
    }
    return rounded;
  }

  function drawRoundedRect(ctx, x, y, w, h, radii) {
    const r =
      typeof radii === 'number'
        ? { tl: radii, tr: radii, br: radii, bl: radii }
        : { tl: radii.tl || 0, tr: radii.tr || 0, br: radii.br || 0, bl: radii.bl || 0 };
    ctx.beginPath();
    ctx.moveTo(x + r.tl, y);
    ctx.lineTo(x + w - r.tr, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r.tr);
    ctx.lineTo(x + w, y + h - r.br);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r.br, y + h);
    ctx.lineTo(x + r.bl, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r.bl);
    ctx.lineTo(x, y + r.tl);
    ctx.quadraticCurveTo(x, y, x + r.tl, y);
    ctx.closePath();
  }

  function wrapCanvasText(ctx, text, maxWidth) {
    const paragraphs = String(text || '').split(/\r?\n/);
    const lines = [];
    for (const para of paragraphs) {
      if (!para) {
        lines.push('');
        continue;
      }
      const words = para.split(/\s+/);
      let current = '';
      for (const word of words) {
        const candidate = current ? `${current} ${word}` : word;
        if (ctx.measureText(candidate).width <= maxWidth) {
          current = candidate;
        } else {
          if (current) lines.push(current);
          if (ctx.measureText(word).width <= maxWidth) {
            current = word;
          } else {
            // Hard-break ultra-long unbroken tokens (handles, URLs)
            let chunk = '';
            for (const ch of Array.from(word)) {
              if (ctx.measureText(chunk + ch).width > maxWidth && chunk) {
                lines.push(chunk);
                chunk = ch;
              } else {
                chunk += ch;
              }
            }
            current = chunk;
          }
        }
      }
      if (current) lines.push(current);
    }
    return lines.length ? lines : [''];
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Could not load image'));
      img.src = src;
    });
  }

  function drawAvatarCircle(ctx, cx, cy, radius, img, initials) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    if (img) {
      const side = Math.min(img.width, img.height);
      const sx = (img.width - side) / 2;
      const sy = (img.height - side) / 2;
      ctx.drawImage(img, sx, sy, side, side, cx - radius, cy - radius, radius * 2, radius * 2);
    } else {
      const grad = ctx.createLinearGradient(cx - radius, cy - radius, cx + radius, cy + radius);
      grad.addColorStop(0, '#f3d5c0');
      grad.addColorStop(1, '#d4a373');
      ctx.fillStyle = grad;
      ctx.fillRect(cx - radius, cy - radius, radius * 2, radius * 2);
      ctx.fillStyle = '#252321';
      ctx.font = `700 ${Math.round(radius * 0.78)}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials, cx, cy + 1);
    }
    ctx.restore();
  }

  function drawVerifiedBadge(ctx, cx, cy, radius) {
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.fillStyle = '#3897f0';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, radius * 0.24);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(cx - radius * 0.38, cy + radius * 0.02);
    ctx.lineTo(cx - radius * 0.08, cy + radius * 0.34);
    ctx.lineTo(cx + radius * 0.42, cy - radius * 0.28);
    ctx.stroke();
    ctx.restore();
  }

  async function renderStickerCanvas(state, qualityId) {
    const tier = QUALITY_CONFIG[qualityId] || QUALITY_CONFIG.hd;
    const scale = tier.scale;
    const isDark = state.theme === 'dark';
    const cardW = state.mode === 'question' ? 320 : 360;
    const pad = 24;
    const fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    let avatarImg = null;
    if (state.avatarDataUrl) {
      try {
        avatarImg = await loadImage(state.avatarDataUrl);
      } catch (_e) {
        avatarImg = null;
      }
    }

    const measureCanvas = document.createElement('canvas');
    const mctx = measureCanvas.getContext('2d');

    let cardH = 120;
    let extraTop = 0;

    if (state.mode === 'comment') {
      const textMaxW = cardW - 20 - 44 - 14 - 20;
      mctx.font = `400 15px ${fontFamily}`;
      const commentLines = wrapCanvasText(mctx, state.comment.text.trim() || 'Write your comment...', textMaxW);
      const replyH = state.comment.replyTo.trim() ? 22 : 0;
      cardH = Math.max(88, 18 + 20 + 6 + commentLines.length * 21 + replyH + 16);
    } else if (state.mode === 'question') {
      extraTop = state.question.showAvatar ? 32 : 0;
      mctx.font = `600 18.5px ${fontFamily}`;
      const promptLines = wrapCanvasText(mctx, state.question.prompt.trim() || 'Ask me a question', cardW - 44);
      const headTop = state.question.showAvatar ? 42 : 22;
      cardH = headTop + promptLines.length * 24 + 14 + 54 + 16;
    } else {
      mctx.font = `700 16px ${fontFamily}`;
      const qLines = wrapCanvasText(mctx, state.poll.question.trim() || 'Ask a poll question', cardW - 40);
      const headH = 18 + qLines.length * 22 + 16;
      const optsH = state.poll.options.length * 46 + Math.max(0, state.poll.options.length - 1) * 10 + 28;
      cardH = headH + optsH;
    }

    const totalW = Math.round((cardW + pad * 2) * scale);
    const totalH = Math.round((cardH + pad * 2 + extraTop) * scale);

    const canvas = document.createElement('canvas');
    canvas.width = totalW;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    ctx.scale(scale, scale);

    const cardX = pad;
    const cardY = pad + extraTop;

    // Soft transparent drop shadow
    ctx.save();
    ctx.shadowColor = 'rgba(0, 0, 0, 0.22)';
    ctx.shadowBlur = 22;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = isDark ? '#1c1c1e' : '#ffffff';

    if (state.mode === 'comment') {
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, { tl: 22, tr: 22, br: 22, bl: 7 });
      ctx.fill();
      ctx.restore();

      const avatarCx = cardX + 20 + 22;
      const avatarCy = cardY + 18 + 22;
      const initials = getInitials(state.comment.username, 'RB');
      drawAvatarCircle(ctx, avatarCx, avatarCy, 22, avatarImg, initials);

      const contentX = cardX + 20 + 44 + 14;
      const textMaxW = cardW - (contentX - cardX) - 20;
      const username = state.comment.username.trim().replace(/^@+/, '') || 'creator.handle';

      ctx.font = `700 14.5px ${fontFamily}`;
      ctx.fillStyle = isDark ? '#f5f5f7' : '#161616';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(username, contentX, cardY + 18, state.comment.verified ? textMaxW - 22 : textMaxW);

      if (state.comment.verified) {
        const nameW = Math.min(ctx.measureText(username).width, textMaxW - 22);
        drawVerifiedBadge(ctx, contentX + nameW + 10, cardY + 25.5, 7);
      }

      ctx.font = `400 15px ${fontFamily}`;
      ctx.fillStyle = isDark ? '#f5f5f7' : '#161616';
      const lines = wrapCanvasText(ctx, state.comment.text.trim() || 'Write your comment...', textMaxW);
      let lineY = cardY + 42;
      for (const line of lines) {
        ctx.fillText(line, contentX, lineY);
        lineY += 21;
      }

      const replyTo = state.comment.replyTo.trim().replace(/^@+/, '');
      if (replyTo) {
        ctx.font = `400 12.5px ${fontFamily}`;
        ctx.fillStyle = isDark ? '#a1a1aa' : '#71717a';
        ctx.fillText(`Replying to ${replyTo}`, contentX, lineY + 4, textMaxW);
      }
    } else if (state.mode === 'question') {
      const accentStops = state.question.accent !== 'classic' ? ACCENT_GRADIENTS[state.question.accent] : null;
      if (accentStops) {
        const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + cardH);
        accentStops.forEach((hex, idx) => grad.addColorStop(idx / Math.max(1, accentStops.length - 1), hex));
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = isDark ? '#1c1c1e' : '#ffffff';
      }
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 20);
      ctx.fill();
      ctx.restore();

      const promptText = state.question.prompt.trim() || 'Ask me a question';
      ctx.font = `600 18.5px ${fontFamily}`;
      const promptLines = wrapCanvasText(ctx, promptText, cardW - 44);
      const headTop = state.question.showAvatar ? 42 : 22;

      ctx.fillStyle = accentStops ? '#ffffff' : isDark ? '#f5f5f7' : '#262626';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      let py = cardY + headTop;
      for (const line of promptLines) {
        ctx.fillText(line, cardX + cardW / 2, py);
        py += 24;
      }

      const boxX = cardX + 16;
      const boxY = py + 14;
      const boxW = cardW - 32;
      const boxH = 54;
      ctx.save();
      drawRoundedRect(ctx, boxX, boxY, boxW, boxH, 12);
      ctx.fillStyle = accentStops
        ? 'rgba(255, 255, 255, 0.24)'
        : isDark
          ? '#2c2c2e'
          : '#efefef';
      ctx.fill();
      ctx.restore();

      ctx.font = `400 15.5px ${fontFamily}`;
      ctx.fillStyle = accentStops
        ? 'rgba(255, 255, 255, 0.86)'
        : isDark
          ? '#98989f'
          : '#8e8e8e';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        state.question.placeholder.trim() || 'Type something...',
        cardX + cardW / 2,
        boxY + boxH / 2,
        boxW - 24
      );

      if (state.question.showAvatar) {
        const cx = cardX + cardW / 2;
        const cy = cardY;
        ctx.save();
        ctx.shadowColor = 'rgba(0, 0, 0, 0.16)';
        ctx.shadowBlur = 10;
        ctx.shadowOffsetY = 3;
        ctx.beginPath();
        ctx.arc(cx, cy, 31, 0, Math.PI * 2);
        ctx.fillStyle = !accentStops && isDark ? '#1c1c1e' : '#ffffff';
        ctx.fill();
        ctx.restore();
        drawAvatarCircle(ctx, cx, cy, 28, avatarImg, getInitials(state.comment.replyTo, 'AC'));
      }
    } else {
      drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 22);
      ctx.fill();
      ctx.restore();

      const qText = state.poll.question.trim() || 'Ask a poll question';
      ctx.font = `700 16px ${fontFamily}`;
      const qLines = wrapCanvasText(ctx, qText, cardW - 40);
      const headH = 18 + qLines.length * 22 + 16;

      ctx.save();
      drawRoundedRect(ctx, cardX, cardY, cardW, headH, { tl: 22, tr: 22, br: 0, bl: 0 });
      ctx.fillStyle = isDark ? '#2c2c2e' : '#1c1c1e';
      ctx.fill();
      ctx.restore();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 16px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      let qy = cardY + 18;
      for (const line of qLines) {
        ctx.fillText(line, cardX + cardW / 2, qy);
        qy += 22;
      }

      const normalized = normalizeVotes(state.poll.options);
      let optY = cardY + headH + 14;
      const optX = cardX + 16;
      const optW = cardW - 32;
      const optH = 46;

      state.poll.options.forEach((opt, idx) => {
        const pct = normalized[idx] || 0;
        ctx.save();
        drawRoundedRect(ctx, optX, optY, optW, optH, 13);
        ctx.fillStyle = isDark ? '#2c2c2e' : '#f3f4f6';
        ctx.fill();

        if (state.poll.showVotes && pct > 0) {
          ctx.clip();
          ctx.fillStyle = 'rgba(56, 151, 240, 0.22)';
          ctx.fillRect(optX, optY, (optW * pct) / 100, optH);
        }
        ctx.restore();

        ctx.font = `600 14.5px ${fontFamily}`;
        ctx.fillStyle = isDark ? '#f5f5f7' : '#161616';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        const label = opt.label.trim() || `Option ${idx + 1}`;
        ctx.fillText(label, optX + 14, optY + optH / 2, state.poll.showVotes ? optW - 64 : optW - 28);

        if (state.poll.showVotes) {
          ctx.font = `700 13.5px ${fontFamily}`;
          ctx.textAlign = 'right';
          ctx.fillText(`${pct}%`, optX + optW - 14, optY + optH / 2);
        }

        optY += optH + 10;
      });
    }

    return { canvas, width: totalW, height: totalH };
  }

  function canvasToBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) return resolve(blob);
        reject(new Error('Could not export canvas to PNG'));
      }, 'image/png');
    });
  }

  function getCsrfToken() {
    const meta = document.querySelector('meta[name="csrf-token"]');
    return meta ? meta.getAttribute('content') || '' : '';
  }

  function initStudio() {
    const root = document.querySelector('.ft-content');
    if (!root) return;

    const defaultHandle = (root.getAttribute('data-default-handle') || 'ashu.creates').replace(/^@+/, '');
    const initialMode = MODE_META[root.getAttribute('data-default-mode')] ? root.getAttribute('data-default-mode') : 'comment';
    const optimizeUrl = root.getAttribute('data-optimize-url') || '/api/instatools/optimize';

    function createDefaultState() {
      return {
        mode: 'comment',
        theme: 'light',
        quality: 'hd',
        stageMode: 'story',
        backdrop: 'studio',
        avatarDataUrl: null,
        comment: {
          username: 'rohan.builds',
          replyTo: defaultHandle,
          text: 'how you get so many interviews',
          verified: true,
        },
        question: {
          prompt: 'Ask me a question',
          placeholder: 'Type something...',
          showAvatar: true,
          accent: 'classic',
        },
        poll: {
          question: 'Which hook grabs attention faster?',
          showVotes: false,
          options: [
            { label: 'Bold result first', votes: 68 },
            { label: 'Curiosity question', votes: 32 },
          ],
        },
      };
    }

    let state = createDefaultState();
    let toastTimer = null;
    let isExporting = false;

    const els = {
      eyebrowMeta: document.getElementById('ft-eyebrow-meta'),
      headerDownloadBtn: document.getElementById('ft-header-download-btn'),
      headerDownloadLabel: document.getElementById('ft-header-download-label'),
      resetBtn: document.getElementById('ft-reset-btn'),
      builderTitle: document.getElementById('ft-builder-title'),
      builderTag: document.getElementById('ft-builder-tag'),
      downloadBtn: document.getElementById('ft-download-btn'),
      downloadBtnLabel: document.getElementById('ft-download-btn-label'),
      copyBtn: document.getElementById('ft-copy-btn'),
      generateBtn: document.getElementById('ft-generate-btn'),
      avatarInput: document.getElementById('ft-avatar-input'),
      avatarPreviewComment: document.getElementById('ft-avatar-preview-comment'),
      avatarPreviewQuestion: document.getElementById('ft-avatar-preview-question'),
      verifiedBtn: document.getElementById('ft-verified-btn'),
      commentUsername: document.getElementById('ft-comment-username'),
      commentReplyTo: document.getElementById('ft-comment-replyto'),
      commentText: document.getElementById('ft-comment-text'),
      commentCount: document.getElementById('ft-comment-count'),
      questionAvatarToggle: document.getElementById('ft-question-avatar-toggle'),
      questionPrompt: document.getElementById('ft-question-prompt'),
      questionCount: document.getElementById('ft-question-count'),
      questionPlaceholder: document.getElementById('ft-question-placeholder'),
      pollQuestion: document.getElementById('ft-poll-question'),
      pollCount: document.getElementById('ft-poll-count'),
      pollVotesToggle: document.getElementById('ft-poll-votes-toggle'),
      pollOptionsList: document.getElementById('ft-poll-options-list'),
      addPollOptionBtn: document.getElementById('ft-add-poll-option'),
      previewStage: document.getElementById('ft-preview-stage'),
      storyPhone: document.getElementById('ft-story-phone'),
      storyHandle: document.getElementById('ft-story-handle'),
      storyAvatarLetter: document.getElementById('ft-story-avatar-letter'),
      stickerMount: document.getElementById('ft-sticker-mount'),
      metaSpecs: document.getElementById('ft-meta-specs'),
      metaBadge: document.getElementById('ft-meta-badge'),
      toast: document.getElementById('ft-toast'),
      fullscreenBtn: document.getElementById('ft-fullscreen-btn'),
      fullscreenModal: document.getElementById('ft-fullscreen-modal'),
      modalStage: document.getElementById('ft-modal-stage'),
    };

    function showToast(message) {
      if (!els.toast) return;
      els.toast.textContent = message;
      els.toast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => {
        els.toast.hidden = true;
      }, 3200);
    }

    function updateAvatarPreviews() {
      const targets = [
        [els.avatarPreviewComment, getInitials(state.comment.username, 'RB')],
        [els.avatarPreviewQuestion, getInitials(state.comment.replyTo, 'AC')],
      ];
      targets.forEach(([el, initials]) => {
        if (!el) return;
        el.textContent = '';
        if (state.avatarDataUrl) {
          const img = document.createElement('img');
          img.src = state.avatarDataUrl;
          img.alt = '';
          el.appendChild(img);
        } else {
          const span = document.createElement('span');
          span.className = 'ft-avatar-initials';
          span.textContent = initials;
          el.appendChild(span);
        }
      });
      document.querySelectorAll('.ft-remove-avatar-btn').forEach((btn) => {
        btn.hidden = !state.avatarDataUrl;
      });
    }

    function createAvatarNode(initials) {
      const wrap = document.createElement('div');
      wrap.className = 'ft-st-avatar';
      if (state.avatarDataUrl) {
        const img = document.createElement('img');
        img.src = state.avatarDataUrl;
        img.alt = '';
        wrap.appendChild(img);
      } else {
        wrap.textContent = initials;
      }
      return wrap;
    }

    function createVerifiedSvg() {
      const ns = 'http://www.w3.org/2000/svg';
      const svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.setAttribute('class', 'ft-st-verified');
      svg.setAttribute('aria-label', 'Verified');
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '10');
      circle.setAttribute('fill', '#3897f0');
      const path = document.createElementNS(ns, 'path');
      path.setAttribute('d', 'M8.5 12.2 10.9 14.6 15.8 9.4');
      path.setAttribute('fill', 'none');
      path.setAttribute('stroke', '#ffffff');
      path.setAttribute('stroke-width', '2.4');
      path.setAttribute('stroke-linecap', 'round');
      path.setAttribute('stroke-linejoin', 'round');
      svg.appendChild(circle);
      svg.appendChild(path);
      return svg;
    }

    function buildStickerDom() {
      const darkClass = state.theme === 'dark' ? ' is-dark' : '';
      if (state.mode === 'comment') {
        const card = document.createElement('div');
        card.className = `ft-sticker ft-sticker-comment${darkClass}`;
        card.appendChild(createAvatarNode(getInitials(state.comment.username, 'RB')));

        const body = document.createElement('div');
        body.className = 'ft-st-body';

        const userRow = document.createElement('div');
        userRow.className = 'ft-st-user-row';
        const uname = document.createElement('span');
        uname.className = 'ft-st-username';
        uname.textContent = state.comment.username.trim().replace(/^@+/, '') || 'creator.handle';
        userRow.appendChild(uname);
        if (state.comment.verified) userRow.appendChild(createVerifiedSvg());
        body.appendChild(userRow);

        const text = document.createElement('p');
        text.className = 'ft-st-text';
        text.textContent = state.comment.text.trim() || 'Write your comment...';
        body.appendChild(text);

        const reply = state.comment.replyTo.trim().replace(/^@+/, '');
        if (reply) {
          const replyEl = document.createElement('p');
          replyEl.className = 'ft-st-reply';
          replyEl.textContent = `Replying to ${reply}`;
          body.appendChild(replyEl);
        }

        card.appendChild(body);
        return card;
      }

      if (state.mode === 'question') {
        const card = document.createElement('div');
        card.className = `ft-sticker ft-sticker-question${darkClass}${state.question.showAvatar ? '' : ' no-avatar'}`;
        card.setAttribute('data-accent', state.question.accent);
        if (state.question.showAvatar) {
          const avWrap = document.createElement('div');
          avWrap.className = 'ft-q-avatar-wrap';
          avWrap.appendChild(createAvatarNode(getInitials(state.comment.replyTo, 'AC')));
          card.appendChild(avWrap);
        }

        const head = document.createElement('div');
        head.className = 'ft-q-head';
        head.textContent = state.question.prompt.trim() || 'Ask me a question';
        card.appendChild(head);

        const inputBox = document.createElement('div');
        inputBox.className = 'ft-q-input-box';
        inputBox.textContent = state.question.placeholder.trim() || 'Type something...';
        card.appendChild(inputBox);
        return card;
      }

      const card = document.createElement('div');
      card.className = `ft-sticker ft-sticker-poll${darkClass}`;

      const head = document.createElement('div');
      head.className = 'ft-poll-head';
      head.textContent = state.poll.question.trim() || 'Ask a poll question';
      card.appendChild(head);

      const optsWrap = document.createElement('div');
      optsWrap.className = 'ft-poll-opts';
      const normalized = normalizeVotes(state.poll.options);

      state.poll.options.forEach((opt, idx) => {
        const pill = document.createElement('div');
        pill.className = 'ft-poll-opt-pill';
        const pct = normalized[idx] || 0;
        if (state.poll.showVotes) {
          const bar = document.createElement('span');
          bar.className = 'ft-poll-opt-bar';
          bar.style.width = `${pct}%`;
          pill.appendChild(bar);
        }
        const label = document.createElement('span');
        label.className = 'ft-poll-opt-label';
        label.textContent = opt.label.trim() || `Option ${idx + 1}`;
        pill.appendChild(label);

        if (state.poll.showVotes) {
          const pctEl = document.createElement('span');
          pctEl.className = 'ft-poll-opt-pct';
          pctEl.textContent = `${pct}%`;
          pill.appendChild(pctEl);
        }
        optsWrap.appendChild(pill);
      });

      card.appendChild(optsWrap);
      return card;
    }

    function renderPollEditor() {
      if (!els.pollOptionsList) return;
      els.pollOptionsList.textContent = '';
      const normalized = normalizeVotes(state.poll.options);

      state.poll.options.forEach((opt, idx) => {
        const row = document.createElement('div');
        row.className = 'ft-poll-opt-row';

        const main = document.createElement('div');
        main.className = 'ft-poll-opt-main';

        const input = document.createElement('input');
        input.type = 'text';
        input.maxLength = 40;
        input.value = opt.label;
        input.placeholder = `Option ${idx + 1}`;
        input.setAttribute('aria-label', `Poll option ${idx + 1}`);
        input.addEventListener('input', () => {
          state.poll.options[idx].label = input.value;
          renderPreview();
        });
        main.appendChild(input);

        if (state.poll.showVotes) {
          const voteRow = document.createElement('div');
          voteRow.className = 'ft-poll-vote-row';
          const range = document.createElement('input');
          range.type = 'range';
          range.min = '0';
          range.max = '100';
          range.value = String(opt.votes);
          range.setAttribute('aria-label', `Vote weight for option ${idx + 1}`);
          const readout = document.createElement('span');
          readout.textContent = `${normalized[idx] || 0}%`;
          range.addEventListener('input', () => {
            state.poll.options[idx].votes = Number(range.value);
            renderPollVoteReadouts();
            renderPreview();
          });
          voteRow.appendChild(range);
          voteRow.appendChild(readout);
          main.appendChild(voteRow);
        }

        row.appendChild(main);

        if (state.poll.options.length > 2) {
          const removeBtn = document.createElement('button');
          removeBtn.type = 'button';
          removeBtn.className = 'ft-icon-btn';
          removeBtn.setAttribute('aria-label', `Remove option ${idx + 1}`);
          removeBtn.textContent = '×';
          removeBtn.addEventListener('click', () => {
            state.poll.options.splice(idx, 1);
            renderPollEditor();
            renderPreview();
          });
          row.appendChild(removeBtn);
        }

        els.pollOptionsList.appendChild(row);
      });

      if (els.addPollOptionBtn) {
        els.addPollOptionBtn.disabled = state.poll.options.length >= 4;
      }
    }

    function renderPollVoteReadouts() {
      const normalized = normalizeVotes(state.poll.options);
      const rows = els.pollOptionsList ? els.pollOptionsList.querySelectorAll('.ft-poll-vote-row span') : [];
      rows.forEach((span, idx) => {
        span.textContent = `${normalized[idx] || 0}%`;
      });
    }

    function updateMetadataDisplay(customDims, customSize) {
      const tier = QUALITY_CONFIG[state.quality] || QUALITY_CONFIG.hd;
      if (els.eyebrowMeta) {
        els.eyebrowMeta.textContent = `3-in-1 Sticker Studio · ${tier.short}`;
      }
      if (els.headerDownloadLabel) {
        els.headerDownloadLabel.textContent = `Download ${tier.short}`;
      }
      if (els.metaBadge) {
        els.metaBadge.textContent = `● ${tier.badge}`;
      }
      if (els.metaSpecs) {
        const dims = customDims || `${Math.round(408 * tier.scale)} px wide`;
        const sizePart = customSize ? ` · ${customSize}` : '';
        els.metaSpecs.textContent = `${dims} · PNG Optimized${sizePart} · Transparent`;
      }
      document.querySelectorAll('.ft-dl-pill').forEach((pill) => {
        pill.classList.toggle('is-selected', pill.getAttribute('data-download-tier') === state.quality);
      });
    }

    function renderPreview() {
      const storyHandle = state.comment.replyTo.trim().replace(/^@+/, '') || defaultHandle;
      if (els.storyHandle) els.storyHandle.textContent = storyHandle;
      if (els.storyAvatarLetter) els.storyAvatarLetter.textContent = storyHandle.slice(0, 1).toUpperCase();

      if (els.stickerMount) {
        els.stickerMount.textContent = '';
        els.stickerMount.appendChild(buildStickerDom());
      }

      if (els.previewStage) {
        els.previewStage.setAttribute('data-stage-mode', state.stageMode);
      }
      if (els.storyPhone) {
        els.storyPhone.setAttribute('data-backdrop', state.backdrop);
      }

      if (els.fullscreenModal && !els.fullscreenModal.hidden && els.modalStage) {
        els.modalStage.textContent = '';
        const clone = els.storyPhone.cloneNode(true);
        clone.removeAttribute('id');
        if (state.stageMode === 'cutout') {
          clone.style.background = 'transparent';
          clone.style.boxShadow = 'none';
          clone.style.border = '0';
          clone.style.aspectRatio = 'auto';
          clone.querySelectorAll('.ft-story-bars, .ft-story-top, .ft-story-bottom').forEach((n) => n.remove());
        }
        els.modalStage.appendChild(clone);
      }

      updateAvatarPreviews();
      updateMetadataDisplay();
    }

    async function buildOptimizedPng(qualityId) {
      const tier = QUALITY_CONFIG[qualityId] || QUALITY_CONFIG.hd;
      const { canvas, width, height } = await renderStickerCanvas(state, tier.id);
      const rawBlob = await canvasToBlob(canvas);

      const safeMode = state.mode;
      const filename = `creatoros-${safeMode}-${tier.id}`;

      try {
        const formData = new FormData();
        formData.append('sticker', rawBlob, `${filename}.png`);
        formData.append('quality', tier.id);
        formData.append('filename', filename);

        const response = await fetch(optimizeUrl, {
          method: 'POST',
          headers: { 'X-CSRF-Token': getCsrfToken() },
          body: formData,
        });

        if (response.ok) {
          const optimizedBlob = await response.blob();
          const outW = Number(response.headers.get('X-Image-Width')) || width;
          const outH = Number(response.headers.get('X-Image-Height')) || height;
          const savings = Number(response.headers.get('X-Savings-Percent')) || 0;
          return {
            blob: optimizedBlob,
            filename: `${filename}.png`,
            width: outW,
            height: outH,
            bytes: optimizedBlob.size,
            savings,
            optimized: true,
          };
        }
      } catch (_err) {
        // Fallback to direct client canvas PNG if server optimization is unreachable
      }

      return {
        blob: rawBlob,
        filename: `${filename}.png`,
        width,
        height,
        bytes: rawBlob.size,
        savings: 0,
        optimized: false,
      };
    }

    function triggerBlobDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }

    async function handleDownload(qualityId) {
      if (isExporting) return;
      isExporting = true;
      const targetTier = qualityId || state.quality;
      const tierMeta = QUALITY_CONFIG[targetTier] || QUALITY_CONFIG.hd;
      const startedAt = performance.now();
      try {
        const result = await buildOptimizedPng(targetTier);
        triggerBlobDownload(result.blob, result.filename);

        const sizeText = formatBytes(result.bytes);
        const sizeLabel = document.querySelector(`[data-tier-size="${targetTier}"]`);
        if (sizeLabel) sizeLabel.textContent = sizeText;
        if (targetTier === state.quality) {
          updateMetadataDisplay(`${result.width} × ${result.height} px`, sizeText);
        }

        const savingsNote = result.savings > 0 ? ` (${result.savings}% smaller)` : '';
        showToast(`Downloaded ${tierMeta.short} · ${sizeText}${savingsNote}`);
        window.CreatorOSTelemetry?.track(`instatools_download_${state.mode}_${targetTier}`, Math.round(performance.now() - startedAt));
      } catch (_err) {
        showToast('Could not generate sticker PNG. Please try again.');
        window.CreatorOSTelemetry?.track('instatools_download_error', 1);
      } finally {
        isExporting = false;
      }
    }

    async function handleCopySticker() {
      if (isExporting) return;
      isExporting = true;
      try {
        const result = await buildOptimizedPng(state.quality);
        if (navigator.clipboard && typeof ClipboardItem !== 'undefined' && navigator.clipboard.write) {
          await navigator.clipboard.write([new ClipboardItem({ 'image/png': result.blob })]);
          showToast(`Copied transparent PNG (${formatBytes(result.bytes)}) to clipboard.`);
        } else {
          triggerBlobDownload(result.blob, result.filename);
          showToast('Clipboard image copy not supported here — downloaded PNG instead.');
        }
      } catch (_err) {
        showToast('Clipboard permission denied. Use Download PNG instead.');
      } finally {
        isExporting = false;
      }
    }

    async function handleGeneratePreview() {
      renderPreview();
      try {
        const result = await buildOptimizedPng(state.quality);
        const sizeText = formatBytes(result.bytes);
        const sizeLabel = document.querySelector(`[data-tier-size="${state.quality}"]`);
        if (sizeLabel) sizeLabel.textContent = sizeText;
        updateMetadataDisplay(`${result.width} × ${result.height} px`, sizeText);
        showToast(`Preview synced · ${result.width} × ${result.height} px · ${sizeText}`);
      } catch (_err) {
        showToast('Preview updated.');
      }
    }

    function handleAvatarFile(file) {
      if (!file) return;
      if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
        showToast('Please upload a PNG, JPG, or WebP image.');
        return;
      }
      if (file.size > MAX_AVATAR_BYTES) {
        showToast('Avatar image must be under 8 MB.');
        return;
      }
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const img = await loadImage(String(reader.result || ''));
          const cropCanvas = document.createElement('canvas');
          cropCanvas.width = AVATAR_SIZE;
          cropCanvas.height = AVATAR_SIZE;
          const ctx = cropCanvas.getContext('2d');
          const side = Math.min(img.width, img.height);
          const sx = (img.width - side) / 2;
          const sy = (img.height - side) / 2;
          ctx.drawImage(img, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
          state.avatarDataUrl = cropCanvas.toDataURL('image/jpeg', 0.88);
          renderPreview();
          showToast('Avatar cropped 1:1 and applied.');
        } catch (_err) {
          showToast('Could not read that image file.');
        }
      };
      reader.onerror = () => showToast('Failed to read avatar file.');
      reader.readAsDataURL(file);
    }

    function setMode(nextMode) {
      if (!MODE_META[nextMode]) return;
      state.mode = nextMode;
      document.querySelectorAll('[data-mode]').forEach((btn) => {
        const active = btn.getAttribute('data-mode') === nextMode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-selected', String(active));
      });
      document.querySelectorAll('[data-panel]').forEach((panel) => {
        panel.hidden = panel.getAttribute('data-panel') !== nextMode;
      });
      const meta = MODE_META[nextMode];
      if (els.builderTitle) els.builderTitle.textContent = meta.title;
      if (els.builderTag) els.builderTag.textContent = meta.tag;
      if (els.downloadBtnLabel) els.downloadBtnLabel.textContent = meta.dlLabel;
      renderPreview();
    }

    function syncInputsFromState() {
      if (els.commentUsername) els.commentUsername.value = state.comment.username;
      if (els.commentReplyTo) els.commentReplyTo.value = state.comment.replyTo;
      if (els.commentText) els.commentText.value = state.comment.text;
      if (els.commentCount) els.commentCount.textContent = `${state.comment.text.length} / 160`;
      if (els.verifiedBtn) {
        els.verifiedBtn.classList.toggle('is-active', state.comment.verified);
        els.verifiedBtn.setAttribute('aria-pressed', String(state.comment.verified));
      }

      if (els.questionPrompt) els.questionPrompt.value = state.question.prompt;
      if (els.questionCount) els.questionCount.textContent = `${state.question.prompt.length} / 80`;
      if (els.questionPlaceholder) els.questionPlaceholder.value = state.question.placeholder;
      if (els.questionAvatarToggle) {
        els.questionAvatarToggle.classList.toggle('is-active', state.question.showAvatar);
        els.questionAvatarToggle.setAttribute('aria-pressed', String(state.question.showAvatar));
      }
      document.querySelectorAll('[data-q-accent]').forEach((btn) => {
        const active = btn.getAttribute('data-q-accent') === state.question.accent;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      });

      if (els.pollQuestion) els.pollQuestion.value = state.poll.question;
      if (els.pollCount) els.pollCount.textContent = `${state.poll.question.length} / 90`;
      if (els.pollVotesToggle) {
        els.pollVotesToggle.classList.toggle('is-active', state.poll.showVotes);
        els.pollVotesToggle.setAttribute('aria-pressed', String(state.poll.showVotes));
      }
      renderPollEditor();
    }

    // Event Wiring
    document.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => setMode(btn.getAttribute('data-mode')));
    });

    document.querySelectorAll('[data-sticker-theme]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.theme = btn.getAttribute('data-sticker-theme') === 'dark' ? 'dark' : 'light';
        document.querySelectorAll('[data-sticker-theme]').forEach((b) => {
          const active = b.getAttribute('data-sticker-theme') === state.theme;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        renderPreview();
      });
    });

    document.querySelectorAll('[data-quality]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const q = btn.getAttribute('data-quality');
        if (!QUALITY_CONFIG[q]) return;
        state.quality = q;
        document.querySelectorAll('[data-quality]').forEach((b) => {
          const active = b.getAttribute('data-quality') === state.quality;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        updateMetadataDisplay();
      });
    });

    document.querySelectorAll('[data-stage-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.stageMode = btn.getAttribute('data-stage-mode') === 'cutout' ? 'cutout' : 'story';
        document.querySelectorAll('[data-stage-mode]').forEach((b) => {
          const active = b.getAttribute('data-stage-mode') === state.stageMode;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        renderPreview();
      });
    });

    document.querySelectorAll('[data-backdrop]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.backdrop = btn.getAttribute('data-backdrop') || 'studio';
        document.querySelectorAll('[data-backdrop]').forEach((b) => {
          const active = b.getAttribute('data-backdrop') === state.backdrop;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        renderPreview();
      });
    });

    document.querySelectorAll('[data-action="upload-avatar"]').forEach((btn) => {
      btn.addEventListener('click', () => els.avatarInput && els.avatarInput.click());
    });

    document.querySelectorAll('[data-action="remove-avatar"]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.avatarDataUrl = null;
        if (els.avatarInput) els.avatarInput.value = '';
        renderPreview();
        showToast('Custom avatar removed.');
      });
    });

    if (els.avatarInput) {
      els.avatarInput.addEventListener('change', () => {
        const file = els.avatarInput.files && els.avatarInput.files[0];
        handleAvatarFile(file);
        els.avatarInput.value = '';
      });
    }

    if (els.verifiedBtn) {
      els.verifiedBtn.addEventListener('click', () => {
        state.comment.verified = !state.comment.verified;
        els.verifiedBtn.classList.toggle('is-active', state.comment.verified);
        els.verifiedBtn.setAttribute('aria-pressed', String(state.comment.verified));
        renderPreview();
      });
    }

    if (els.commentUsername) {
      els.commentUsername.addEventListener('input', () => {
        state.comment.username = els.commentUsername.value;
        renderPreview();
      });
    }

    if (els.commentReplyTo) {
      els.commentReplyTo.addEventListener('input', () => {
        state.comment.replyTo = els.commentReplyTo.value;
        renderPreview();
      });
    }

    if (els.commentText) {
      els.commentText.addEventListener('input', () => {
        state.comment.text = els.commentText.value;
        if (els.commentCount) els.commentCount.textContent = `${state.comment.text.length} / 160`;
        renderPreview();
      });
    }

    document.querySelectorAll('[data-quick-comment]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-quick-comment') || '';
        state.comment.text = val;
        if (els.commentText) els.commentText.value = val;
        if (els.commentCount) els.commentCount.textContent = `${val.length} / 160`;
        renderPreview();
      });
    });

    if (els.questionAvatarToggle) {
      els.questionAvatarToggle.addEventListener('click', () => {
        state.question.showAvatar = !state.question.showAvatar;
        els.questionAvatarToggle.classList.toggle('is-active', state.question.showAvatar);
        els.questionAvatarToggle.setAttribute('aria-pressed', String(state.question.showAvatar));
        renderPreview();
      });
    }

    if (els.questionPrompt) {
      els.questionPrompt.addEventListener('input', () => {
        state.question.prompt = els.questionPrompt.value;
        if (els.questionCount) els.questionCount.textContent = `${state.question.prompt.length} / 80`;
        renderPreview();
      });
    }

    if (els.questionPlaceholder) {
      els.questionPlaceholder.addEventListener('input', () => {
        state.question.placeholder = els.questionPlaceholder.value;
        renderPreview();
      });
    }

    document.querySelectorAll('[data-q-accent]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.question.accent = btn.getAttribute('data-q-accent') || 'classic';
        document.querySelectorAll('[data-q-accent]').forEach((b) => {
          const active = b.getAttribute('data-q-accent') === state.question.accent;
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        renderPreview();
      });
    });

    document.querySelectorAll('[data-quick-question]').forEach((chip) => {
      chip.addEventListener('click', () => {
        const val = chip.getAttribute('data-quick-question') || '';
        state.question.prompt = val;
        if (els.questionPrompt) els.questionPrompt.value = val;
        if (els.questionCount) els.questionCount.textContent = `${val.length} / 80`;
        renderPreview();
      });
    });

    if (els.pollQuestion) {
      els.pollQuestion.addEventListener('input', () => {
        state.poll.question = els.pollQuestion.value;
        if (els.pollCount) els.pollCount.textContent = `${state.poll.question.length} / 90`;
        renderPreview();
      });
    }

    if (els.pollVotesToggle) {
      els.pollVotesToggle.addEventListener('click', () => {
        state.poll.showVotes = !state.poll.showVotes;
        els.pollVotesToggle.classList.toggle('is-active', state.poll.showVotes);
        els.pollVotesToggle.setAttribute('aria-pressed', String(state.poll.showVotes));
        renderPollEditor();
        renderPreview();
      });
    }

    if (els.addPollOptionBtn) {
      els.addPollOptionBtn.addEventListener('click', () => {
        if (state.poll.options.length >= 4) return;
        state.poll.options.push({ label: `Option ${state.poll.options.length + 1}`, votes: 20 });
        renderPollEditor();
        renderPreview();
      });
    }

    document.querySelectorAll('[data-quick-poll]').forEach((chip) => {
      chip.addEventListener('click', () => {
        try {
          const parsed = JSON.parse(chip.getAttribute('data-quick-poll') || '{}');
          if (parsed.q) state.poll.question = parsed.q;
          if (Array.isArray(parsed.opts) && parsed.opts.length >= 2) {
            state.poll.options = parsed.opts.slice(0, 4).map((label, idx) => ({
              label,
              votes: idx === 0 ? 60 : 40,
            }));
          }
          syncInputsFromState();
          renderPreview();
        } catch (_e) {
          // Ignore malformed preset
        }
      });
    });

    // Downloads & Actions
    if (els.headerDownloadBtn) els.headerDownloadBtn.addEventListener('click', () => handleDownload(state.quality));
    if (els.downloadBtn) els.downloadBtn.addEventListener('click', () => handleDownload(state.quality));
    if (els.copyBtn) els.copyBtn.addEventListener('click', handleCopySticker);
    if (els.generateBtn) els.generateBtn.addEventListener('click', handleGeneratePreview);

    document.querySelectorAll('[data-download-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tier = btn.getAttribute('data-download-tier');
        if (QUALITY_CONFIG[tier]) {
          state.quality = tier;
          document.querySelectorAll('[data-quality]').forEach((b) => {
            const active = b.getAttribute('data-quality') === state.quality;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-pressed', String(active));
          });
          handleDownload(tier);
        }
      });
    });

    if (els.resetBtn) {
      els.resetBtn.addEventListener('click', () => {
        const currentMode = state.mode;
        state = createDefaultState();
        state.mode = currentMode;
        syncInputsFromState();
        setMode(currentMode);
        document.querySelectorAll('[data-sticker-theme]').forEach((b) => {
          const active = b.getAttribute('data-sticker-theme') === 'light';
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        document.querySelectorAll('[data-quality]').forEach((b) => {
          const active = b.getAttribute('data-quality') === 'hd';
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        document.querySelectorAll('[data-stage-mode]').forEach((b) => {
          const active = b.getAttribute('data-stage-mode') === 'story';
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        document.querySelectorAll('[data-backdrop]').forEach((b) => {
          const active = b.getAttribute('data-backdrop') === 'studio';
          b.classList.toggle('is-active', active);
          b.setAttribute('aria-pressed', String(active));
        });
        showToast('Sticker studio reset to defaults.');
      });
    }

    // Fullscreen modal
    function closeFullscreen() {
      if (!els.fullscreenModal) return;
      els.fullscreenModal.hidden = true;
      document.body.style.overflow = '';
    }

    if (els.fullscreenBtn && els.fullscreenModal) {
      els.fullscreenBtn.addEventListener('click', () => {
        els.fullscreenModal.hidden = false;
        document.body.style.overflow = 'hidden';
        renderPreview();
      });
    }

    document.querySelectorAll('[data-action="close-fullscreen"]').forEach((el) => {
      el.addEventListener('click', closeFullscreen);
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && els.fullscreenModal && !els.fullscreenModal.hidden) {
        closeFullscreen();
      }
    });

    // Initial render
    syncInputsFromState();
    setMode(initialMode);
  }

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = { formatBytes, getInitials, normalizeVotes, QUALITY_CONFIG };
  } else {
    document.addEventListener('DOMContentLoaded', initStudio);
  }
})();

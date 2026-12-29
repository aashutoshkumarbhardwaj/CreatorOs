(function(root,factory) {
  if (typeof module === 'object' && module.exports) module.exports=factory();
  else root.ProfileFields=factory();
})(typeof globalThis !== 'undefined' ? globalThis : this,function() {
  const platforms=[['Profile URL / website',''],['Instagram','instagram.com/'],['YouTube','youtube.com/@'],['X','x.com/'],['LinkedIn','linkedin.com/in/'],['TikTok','tiktok.com/@'],['Facebook','facebook.com/'],['Threads','threads.net/@'],['GitHub','github.com/'],['Telegram','t.me/'],['Twitch','twitch.tv/'],['Pinterest','pinterest.com/'],['Snapchat','snapchat.com/add/'],['Reddit','reddit.com/user/'],['Medium','medium.com/@']];
  function profileURL(prefix,raw) {
    const value=String(raw || '').trim();
    if (!value || /\s/.test(value)) return '';
    const full=/^https:\/\//i.test(value);
    if (prefix && !full && !/^@?[\p{L}\p{N}_.-]{1,100}$/u.test(value)) return '';
    const path=full ? value : prefix ? 'https://'+prefix+encodeURIComponent(value.replace(/^@/,'')) : 'https://'+value;
    try {
      const url=new URL(path);
      return url.protocol==='https:' && url.hostname.includes('.') && !url.username && !url.password && url.href.length<=500 ? url.href : '';
    } catch { return ''; }
  }
  return {platforms,profileURL};
});

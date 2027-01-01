// Redirect only the known public www alias. OAuth and webhook URLs must be exact;
// never redirect them, or POST requests containing provider/user state.
module.exports = function canonicalHost(req, res, next) {
  if (process.env.CANONICAL_HOST_REDIRECT_ENABLED !== 'true' || !['GET', 'HEAD'].includes(req.method) || req.hostname !== 'www.creatorstool.in' ||
      /^\/(?:api|auth)(?:\/|$)/.test(req.path)) return next();
  res.redirect(308, 'https://creatorstool.in' + req.originalUrl);
};

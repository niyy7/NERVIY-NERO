'use strict';

// One Vercel Function dispatches the existing API handlers.
// The handler implementations remain separate modules so local Express
// and the serverless deployment share the same behavior.
const handlers = Object.freeze({
  accounts: require('../api-handlers/accounts'),
  arvion: require('../api-handlers/arvion'),
  auth: require('../api-handlers/auth'),
  chat: require('../api-handlers/chat'),
  flock: require('../api-handlers/flock'),
  klyra: require('../api-handlers/klyra'),
  maps: require('../api-handlers/maps'),
  mcp: require('../api-handlers/mcp'),
  music: require('../api-handlers/music'),
  'nexus-agent': require('../api-handlers/nexus-agent'),
  satellites: require('../api-handlers/satellites'),
  science: require('../api-handlers/science'),
  servion: require('../api-handlers/servion'),
  system: require('../api-handlers/system'),
  voice: require('../api-handlers/voice'),
});

const routeAliases = Object.freeze({
  ping: 'science',
  astronomy: 'science',
  weather: 'science',
});

function sendNotFound(res) {
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error: 'Rota de API não encontrada.' }));
}

module.exports = async function apiRouter(req, res) {
  const url = new URL(req.url || '/', 'http://localhost');
  const segments = url.pathname.split('/').filter(Boolean);
  const apiIndex = segments.indexOf('api');
  const routeSegments = apiIndex >= 0 ? segments.slice(apiIndex + 1) : [];

  // Vercel catch-all parameters are available as req.query.path on runtimes
  // that expose the internal route path rather than the original request URL.
  let routeName = routeSegments[0] || '';
  if (!handlers[routeName]) {
    const dynamicPath = req.query && req.query.path;
    const dynamicSegments = Array.isArray(dynamicPath)
      ? dynamicPath
      : (typeof dynamicPath === 'string' ? dynamicPath.split('/') : []);
    routeName = dynamicSegments[0] || routeName;
  }

  if (routeAliases[routeName]) {
    const originalRoute = routeName;
    routeName = routeAliases[routeName];
    url.searchParams.set('route', originalRoute);
  }

  const target = handlers[routeName];
  if (typeof target !== 'function') return sendNotFound(res);

  // Preserve the legacy OAuth-start path even if a platform rewrite is skipped.
  if (
    routeName === 'auth' &&
    routeSegments[1] === 'oauth' &&
    routeSegments[2] === 'start' &&
    !url.searchParams.has('action')
  ) {
    url.searchParams.set('action', 'oauth_start');
  }

  url.pathname = `/api/${routeName}`;
  req.url = `${url.pathname}${url.search}`;
  return target(req, res);
};

const crypto = require('crypto');

function pseudonymize(value) {
  if (!value) return 'anonymous';
  const hash = crypto
    .createHash('sha256')
    .update(String(value).trim().toLowerCase())
    .digest('hex');
  return `actor_${hash.slice(0, 12)}`;
}

function getCorrelationId(req) {
  return (
    req?.headers?.['x-request-id'] ||
    req?.headers?.['x-vercel-id'] ||
    crypto.randomUUID()
  );
}

/**
 * Structured, redacted security event logger.
 * Never logs OTPs, passwords, session tokens, full emails/phones, or certificate payloads.
 */
function logSecurityEvent({
  eventType,
  outcome,
  severity = 'INFO',
  req = null,
  actor = null,
  status = null,
  detail = null,
}) {
  const entry = {
    timestamp: new Date().toISOString(),
    eventType,
    outcome,
    severity,
    correlationId: getCorrelationId(req),
    actor: pseudonymize(actor),
    route: req ? req.originalUrl?.split('?')[0] || req.path : null,
    method: req ? req.method : null,
    status,
    detail: detail ? String(detail).slice(0, 180) : null,
  };

  if (severity === 'ERROR' || severity === 'CRITICAL') {
    console.error(JSON.stringify(entry));
  } else if (severity === 'WARN') {
    console.warn(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(entry));
  }
}

module.exports = { logSecurityEvent, pseudonymize, getCorrelationId };

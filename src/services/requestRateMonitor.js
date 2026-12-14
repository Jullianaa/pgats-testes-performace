// Arrival rate: counts requests observed during the trailing one-second window.
const arrivals = [];
function recordRequest(now = Date.now()) { arrivals.push(now); prune(now); }
function prune(now = Date.now()) { while (arrivals.length && arrivals[0] <= now - 1000) arrivals.shift(); }
function getRequestsPerSecond(now = Date.now()) { prune(now); return arrivals.length; }
function reset() { arrivals.length = 0; }
module.exports = { recordRequest, getRequestsPerSecond, reset };

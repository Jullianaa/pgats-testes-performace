const monitor = require('../services/requestRateMonitor');
module.exports = (req, res, next) => { monitor.recordRequest(); next(); };

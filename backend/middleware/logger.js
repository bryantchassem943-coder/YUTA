export const requestLogger = (req, res, next) => {
  const start = Date.now();

  res.on('finish', () => {
    const duration = Date.now() - start;
    const log = `${req.method} ${req.path} - ${res.statusCode} - ${duration}ms`;

    if (res.statusCode >= 400) {
      console.error(`âŒ ${log}`);
    } else {
      console.log(`âœ“ ${log}`);
    }
  });

  next();
};

export const logger = {
  info: (message) => console.log(`â„¹ï¸  ${message}`),
  error: (message) => console.error(`âŒ ${message}`),
  warn: (message) => console.warn(`âš ï¸  ${message}`),
  success: (message) => console.log(`âœ“ ${message}`)
};


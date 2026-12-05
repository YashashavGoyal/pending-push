import { FastifyRequest } from 'fastify';
import { UAParser } from 'ua-parser-js';
import { ClientDeviceInfo } from '../types/index.js';

export const parseClientDeviceInfo = (request: FastifyRequest): ClientDeviceInfo => {
  const userAgentString = request.headers['user-agent'] || 'Unknown Device';
  const parser = new UAParser(userAgentString);
  const browser = parser.getBrowser();
  const os = parser.getOS();
  const device = parser.getDevice();

  const browserName = browser.name ? `${browser.name} ${browser.version || ''}`.trim() : 'Unknown Browser';
  const osName = os.name ? `${os.name} ${os.version || ''}`.trim() : 'Unknown OS';

  let deviceName = `${browserName} on ${osName}`;
  if (device.model) {
    deviceName = `${device.vendor || ''} ${device.model} (${browserName})`.trim();
  }
  deviceName = deviceName.slice(0, 150);

  // Rely on Fastify trustProxy for client IP resolution and bound to varchar(45)
  const ipAddress = (request.ip || '127.0.0.1').trim().slice(0, 45);

  return {
    deviceName,
    ipAddress,
    userAgent: userAgentString,
    metadata: {
      browser: browser.name || 'Unknown',
      browserVersion: browser.version || '',
      os: os.name || 'Unknown',
      osVersion: os.version || '',
      deviceType: device.type || 'desktop',
      deviceModel: device.model || '',
      deviceVendor: device.vendor || '',
    },
  };
};

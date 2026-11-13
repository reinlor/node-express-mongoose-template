import { normalizePort } from "../../src/utils/port"

describe('normalizePort', () => {
  describe('undefined values', () => {
    it('returns the default port (3000) when val is undefined', () => {
      expect(normalizePort(undefined)).toBe(3000);
    });

    it('returns a custom default port when val is undefined', () => {
      expect(normalizePort(undefined, 8080)).toBe(8080);
    });
  });

  describe('valid port numbers', () => {
    it('parses and returns a valid numeric string', () => {
      expect(normalizePort('4000')).toBe(4000);
    });

    it('returns a valid number', () => {
      expect(normalizePort(5000)).toBe(5000);
    });

    it('handles the minimum and maximum boundary values', () => {
      expect(normalizePort(0)).toBe(0);
      expect(normalizePort('0')).toBe(0);
      expect(normalizePort(65535)).toBe(65535);
      expect(normalizePort('65535')).toBe(65535);
    });
  });

  describe('invalid port numbers (out of range)', () => {
    it('returns the default port for negative numbers', () => {
      expect(normalizePort(-1)).toBe(3000);
      expect(normalizePort('-100')).toBe(3000);
    });

    it('returns the default port for numbers greater than 65535', () => {
      expect(normalizePort(65536)).toBe(3000);
      expect(normalizePort('70000')).toBe(3000);
    });
  });

  describe('named pipes (non-numeric strings)', () => {
    it('returns the original string if it is not a number (e.g., a named pipe)', () => {
      expect(normalizePort('pipe:named-pipe')).toBe('pipe:named-pipe');
      expect(normalizePort('TestPipe')).toBe('TestPipe');
    });

    it('returns the default port if the string is empty or contains only whitespace', () => {
      expect(normalizePort('')).toBe(3000);
      expect(normalizePort('   ')).toBe(3000);
    });
  });
});
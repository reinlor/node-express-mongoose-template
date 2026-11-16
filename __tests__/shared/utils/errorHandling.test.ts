import { describe, expect, it } from '@jest/globals';
import { sanitizedError } from '../../../src/shared/utils/errorHandling';

describe('sanitizedError', () => {
    describe('when given an Error instance', () => {
        it('returns the error name and the supplied safe message', () => {
            const error = new Error('Sensitive database URI: mongodb://admin:secret@localhost:27017');

            expect(sanitizedError(error, 'Database connection failed')).toEqual({
                name: 'Error',
                message: 'Database connection failed',
            });
        });

        it('uses the default message when no message is supplied', () => {
            const error = new Error('Original error message');

            expect(sanitizedError(error)).toEqual({
                name: 'Error',
                message: 'An error has Occured',
            });
        });

        it('preserves the name of built-in Error subclasses', () => {
            const error = new TypeError('Sensitive implementation detail');

            expect(sanitizedError(error, 'Invalid database configuration')).toEqual({
                name: 'TypeError',
                message: 'Invalid database configuration',
            });
        });

        it('does not expose the original message or stack', () => {
            const secret = 'mongodb://admin:SuperSecretPassword@localhost:27017';
            const error = new Error(secret);
            const result = sanitizedError(error, 'Database connection failed');
            const serializedResult = JSON.stringify(result);

            expect(result).not.toHaveProperty('stack');
            expect(serializedResult).not.toContain(secret);
            expect(serializedResult).not.toContain('SuperSecretPassword');
        });

        it('does not copy additional enumerable properties from the original error', () => {
            const error = Object.assign(new Error('Sensitive error'), {
                uri: 'mongodb://admin:secret@localhost:27017',
                token: 'sensitive-token',
            });

            expect(sanitizedError(error, 'Database operation failed')).toEqual({
                name: 'Error',
                message: 'Database operation failed',
            });
        });
    });

    describe('when given a non-Error value', () => {
        it.each([
            ['null', null],
            ['undefined', undefined],
            ['a string', 'Sensitive error string'],
            ['a number', 500],
            ['a plain object', { message: 'Sensitive object message', password: 'secret' }],
        ] as const)('returns a generic result for %s', (_description, value) => {
            expect(sanitizedError(value)).toEqual({
                message: 'Unknown error',
            });
        });

        it('does not expose a non-Error value or the optional message', () => {
            const sensitiveValue = {
                message: 'mongodb://admin:secret@localhost:27017',
                password: 'SuperSecretPassword',
            };

            const result = sanitizedError(sensitiveValue, 'Database connection failed');
            const serializedResult = JSON.stringify(result);

            expect(result).toEqual({ message: 'Unknown error' });
            expect(serializedResult).not.toContain('mongodb://');
            expect(serializedResult).not.toContain('SuperSecretPassword');
            expect(serializedResult).not.toContain('Database connection failed');
        });
    });
});

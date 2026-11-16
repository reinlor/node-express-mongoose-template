export const normalizePort = (
    val: string | number | undefined,
    defaultPort: number = 3000
): number | string => {
    if (val === undefined) {
        return defaultPort;
    }

    const port = typeof val === 'string' ? parseInt(val, 10) : val;

    if (isNaN(port)) {
        return defaultPort;
    }

    if (port >= 0 && port <= 65535) {
        return port;
    }

    return defaultPort;
}
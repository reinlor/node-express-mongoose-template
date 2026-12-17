export interface ReadinessPayload {
    status: string;
    uptime: number;
    isDbConnected: boolean,
    isRedisConnected: boolean,
    timestamp: string;
}
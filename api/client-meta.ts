// api/client-meta.ts
export const config = {
    runtime: 'edge',
};

function extractClientIp(headers: Headers): string | null {
    const candidates = [
        headers.get('cf-connecting-ip'),
        headers.get('true-client-ip'),
        headers.get('x-real-ip'),
        headers.get('x-client-ip'),
    ];

    for (const raw of candidates) {
        if (raw && raw.trim().length > 0) {
            return raw.trim();
        }
    }

    const forwardedFor = headers.get('x-forwarded-for');
    if (forwardedFor && forwardedFor.trim().length > 0) {
        const firstIp = forwardedFor.split(',')[0]?.trim();
        if (firstIp) return firstIp;
    }

    return null;
}

export default function handler(request: Request): Response {
    const ipAddress = extractClientIp(request.headers);
    const userAgent = request.headers.get('user-agent') ?? null;

    return new Response(
        JSON.stringify({
            ipAddress,
            userAgent,
            timestamp: new Date().toISOString(),
        }),
        {
            status: 200,
            headers: {
                'Content-Type': 'application/json; charset=utf-8',
                'Cache-Control': 'no-store, no-cache, must-revalidate',
            },
        }
    );
}
import type { FastifyReply, FastifyRequest } from "fastify";
import { auth, prisma } from "./auth.js";
import { hasRole, type UserRole } from "./permissions.js";
import { getApiToken } from "./api-tokens.js";

export type SessionUser = typeof auth.$Infer.Session.user;

export async function getSession(request: FastifyRequest) {
    let session;

    try {
        session = await auth.api.getSession({
            headers: request.headers as HeadersInit,
        });
    } catch (error) {
        console.error("[auth] getSession failed:", error);
        throw error;
    }

    if (session) {
        const user = await prisma.user.findUnique({
            where: { id: session.user.id },
            select: {
                isBanned: true,
                bannedUntil: true,
                registrationStatus: true,
            },
        });

        if (!user) return null;

        if (user.registrationStatus !== "approved") {
            return null;
        }

        if (user.isBanned && (!user.bannedUntil || user.bannedUntil > new Date())) {
            return null;
        }

        return session;
    }

    const apiToken = await getApiToken(request);
    if (!apiToken) return null;

    const user = await prisma.user.findUnique({
        where: { id: apiToken.userId },
    });

    if (!user) return null;

    if (user.registrationStatus !== "approved") {
        return null;
    }

    if (!user || (user.isBanned && (!user.bannedUntil || user.bannedUntil > new Date()))) {
        return null;
    }

    return {
        user: user as SessionUser,
        session: {
            id: `api-token:${apiToken.id}`,
            token: "",
            userId: user.id,
            expiresAt: apiToken.expiresAt ?? new Date("9999-12-31T23:59:59.999Z"),
            createdAt: apiToken.createdAt ?? new Date(),
            updatedAt: apiToken.createdAt ?? new Date(),
        },
    };
}

export async function requireSessionUser(
    request: FastifyRequest,
    reply: FastifyReply,
): Promise<SessionUser | undefined> {
    const session = await getSession(request);
    if (!session || session.session.id.startsWith("api-token:")) {
        await reply.code(401).send({
            error: {
                code: "SESSION_REQUIRED",
                message: "A web session is required for API token management.",
            },
        });
        return undefined;
    }
    return session.user;
}

export async function requireUser(
    request: FastifyRequest,
    reply: FastifyReply,
): Promise<SessionUser | undefined> {
    const session = await getSession(request);

    if (!session) {
        await reply.code(401).send({
            error: {
                code: "UNAUTHORIZED",
                message: "Authentication is required.",
            },
        });
        return undefined;
    }

    return session.user;
}

export async function requireRole(
    request: FastifyRequest,
    reply: FastifyReply,
    requiredRole: UserRole,
): Promise<SessionUser | undefined> {
    const user = await requireUser(request, reply);
    if (!user) return undefined;

    const roleRecord = await prisma.user.findUnique({
        where: { id: user.id },
        select: { role: true },
    });

    if (!roleRecord || !hasRole(roleRecord.role, requiredRole)) {
        await reply.code(403).send({
            error: {
                code: "FORBIDDEN",
                message: "You do not have permission to perform this action.",
            },
        });
        return undefined;
    }

    return user;
}

export function ok<T>(data: T) {
    return { data };
}

export function collection<T>(data: T[], page: number, limit: number, total: number) {
    return {
        data,
        pagination: {
            page,
            limit,
            total,
            totalPages: Math.ceil(total / limit),
        },
    };
}

export function parsePagination(query: Record<string, unknown>) {
    const page = Math.max(1, Number(query.page ?? 1) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit ?? 24) || 24));

    return {
        page,
        limit,
        skip: (page - 1) * limit,
    };
}

export function parseOrder(value: unknown): "asc" | "desc" {
    return value === "asc" ? "asc" : "desc";
}

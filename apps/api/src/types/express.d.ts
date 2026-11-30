export {};

declare global {
  namespace Express {
    interface Request {
      dockClaimAuth?: {
        userId: string;
        organizationId: string;
        name: string;
        email: string;
        role: "ADMIN" | "USER";
      };
    }
  }
}
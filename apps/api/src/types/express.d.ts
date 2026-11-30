export {};

declare global {
  namespace Express {
    interface Request {
      auth?: {
        userId: string;
        organizationId: string;
        name: string;
        email: string;
        role: "ADMIN" | "USER";
      };
    }
  }
}
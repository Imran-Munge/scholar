declare module 'npm:@supabase/supabase-js@2' {
  export type SupabaseClient = any;
  export const createClient: (...args: any[]) => SupabaseClient;
}

declare module 'npm:@aws-sdk/client-s3@3' {
  export class S3Client {
    constructor(config: any);
    send(command: any): Promise<any>;
  }
  export class DeleteObjectCommand {
    constructor(input: any);
  }
  export class HeadObjectCommand {
    constructor(input: any);
  }
  export class PutObjectCommand {
    constructor(input: any);
  }
  export class GetObjectCommand {
    constructor(input: any);
  }
}

declare module 'npm:@aws-sdk/s3-request-presigner@3' {
  export function getSignedUrl(client: any, command: any, options?: any): Promise<string>;
}

declare const Deno: {
  env: {
    get(name: string): string | undefined;
  };
  serve(handler: (request: Request) => Response | Promise<Response>): void;
};


declare module 'npm:livekit-server-sdk@2.20.1' {
  export class AccessToken {
    constructor(apiKey: string, apiSecret: string, options: { identity: string; ttl?: string | number });
    addGrant(grant: {
      roomJoin?: boolean;
      room?: string;
      canPublish?: boolean;
      canSubscribe?: boolean;
      canPublishData?: boolean;
    }): void;
    toJwt(): Promise<string>;
  }
}

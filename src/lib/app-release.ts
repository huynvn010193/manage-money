import 'server-only';

export const appRelease =
  process.env.VERCEL_DEPLOYMENT_ID ||
  process.env.VERCEL_GIT_COMMIT_SHA ||
  process.env.MANAGE_MONEY_RELEASE ||
  null;

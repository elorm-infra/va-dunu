import { handleApiRequest } from '../server/handler.mjs';

export default async function handler(req, res) {
  return handleApiRequest(req, res);
}

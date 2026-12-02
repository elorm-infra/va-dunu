import { handleApiRequest } from '../server/handler.mjs';
import { createHostingNodeAdapter,isHostingPath } from '../server/hosting/node-adapter.mjs';

const hosting=createHostingNodeAdapter();
export default async function handler(req,res){
  if(isHostingPath(req.url))return hosting(req,res);
  return handleApiRequest(req,res);
}

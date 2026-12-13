import SwaggerParser from "@apidevtools/swagger-parser";
import { openapi } from "../server/contract.ts";
await SwaggerParser.validate(openapi);

// scripts 진입점에서 가장 먼저 import 한다. CLAUDE.md 3장: 환경 변수는 .env.local 만 쓴다.
import { config } from "dotenv";

config({ path: ".env.local", quiet: true });

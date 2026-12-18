import * as dotenv from "dotenv";
import path from "path";

dotenv.config();
if (!process.env.DATABASE_URL && !process.env.DB_URL) {
  dotenv.config({ path: path.resolve(__dirname, "../../.env") });
}

import app from "./server";

const PORT = Number(process.env.PORT) || 3131;

app.listen(PORT, () => {
  console.log(`Server is running at http://localhost:${PORT}`);
});

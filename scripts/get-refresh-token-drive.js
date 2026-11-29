const { google } = require("googleapis");
const readline = require("readline");
require("dotenv").config({ path: ".env.local" });

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;
const REDIRECT_URI = "http://localhost:3000/api/auth/callback";

const oauth2Client = new google.auth.OAuth2(
  CLIENT_ID,
  CLIENT_SECRET,
  REDIRECT_URI
);

// Mantém todos os escopos do Classroom + adiciona leitura de Sheets e Drive
const SCOPES = [
  "https://www.googleapis.com/auth/classroom.courses.readonly",
  "https://www.googleapis.com/auth/classroom.coursework.students",
  "https://www.googleapis.com/auth/classroom.announcements",
  "https://www.googleapis.com/auth/classroom.profile.emails",
  "https://www.googleapis.com/auth/classroom.rosters.readonly",
  "https://www.googleapis.com/auth/spreadsheets.readonly",
  "https://www.googleapis.com/auth/drive.readonly",
];

const url = oauth2Client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  login_hint: "mrff@cesar.school",
  scope: SCOPES,
});

console.log("\n======================================================");
console.log("🔗 ACESSE ESTE LINK NO NAVEGADOR (CONTA mrff@cesar.school):");
console.log("======================================================\n");
console.log(url);
console.log("\n======================================================");
console.log("Após autorizar, o navegador vai redirecionar para:");
console.log("http://localhost:3000/api/auth/callback?code=...");
console.log("(Se aparecer erro de página não encontrada, é normal!)");
console.log("Copie a URL inteira da barra de endereços e cole abaixo.");

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

rl.question('\nCole a URL inteira (ou apenas o "code") aqui: ', async (inputCode) => {
  try {
    let code = inputCode.trim();
    if (code.includes("code=")) {
      const match = code.match(/code=([^&]+)/);
      if (match) {
        code = match[1];
      }
    }
    const { tokens } = await oauth2Client.getToken(decodeURIComponent(code));
    console.log("\n✅ AUTORIZAÇÃO CONCLUÍDA PARA mrff@cesar.school!\n");
    if (tokens.refresh_token) {
      console.log("Atualize GOOGLE_REFRESH_TOKEN no .env.local e na Vercel com:");
      console.log("\n------------------------------------------------------");
      console.log(`GOOGLE_REFRESH_TOKEN=${tokens.refresh_token}`);
      console.log("------------------------------------------------------\n");
    } else {
      console.log("⚠️ Nenhum refresh_token retornado. Tente revogar o acesso em myaccount.google.com/permissions e rodar novamente.");
    }
  } catch (err) {
    console.error("\n❌ Erro ao gerar token:", err.message);
  } finally {
    rl.close();
  }
});

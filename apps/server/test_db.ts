import { db, folders } from '@teledrive/db';
async function test() {
  const allFolders = await db.select().from(folders);
  console.log(allFolders.map(f => ({ name: f.name, chatId: f.telegramChatId })));
  process.exit(0);
}
test();

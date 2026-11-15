// How Claude Code is signed in on the PC that runs the bot, said the same way by the overview's check and the
// bot page's account card (audit B7: one said start-bot.cmd, the other setup-claude-login.cmd). A file of its
// own, so the overview does not load the bot page's words for one line.
import { LOGIN_CMD } from '../../../../../lib/contract/app';

export const CLAUDE_LOGIN = {
  notLoggedIn: 'ยังไม่ได้ login',
  howToLogin: `ดับเบิลคลิก ${LOGIN_CMD} บนคอมที่รันบอต แล้ว login ในเบราว์เซอร์ที่เปิดขึ้น`,
} as const;

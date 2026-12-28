// Both keys hold the user, because an answer can arrive after another user logged in on this device.

// The query key of the current conversation with the coach.
export const conversationKeyOf = (userId: string) => ["coach-conversation", userId];

// The key of a question on its way to the coach, so that the screen can find it after the user left and came back.
export const askKeyOf = (userId: string) => ["coach-ask", userId];

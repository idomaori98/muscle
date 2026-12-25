// The first user, now the owner's account. The seed creates it with this fixed id, safely
// more than once, and account:set-owner gives it an email and a password. The API does not
// use this id: it knows the user only from the login cookie.
export const DEFAULT_USER_ID = "00000000-0000-4000-8000-000000000001";

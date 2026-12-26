// Asks the coach one question from the terminal and shows everything about the call: what was
// sent, what came back, how many tokens and what they cost. For trying out the instructions.
// Usage: npm run coach:ask -w @training/server -- "your question"
import { askCoach, COACH_INSTRUCTIONS, COACH_MODEL } from "../coach.js";

// Dollars per million tokens on the paid tier, checked on 2026-12-26. The free tier costs
// nothing. Thinking is billed as output. Update these together with COACH_MODEL.
const PRICE = { input: 0.3, output: 2.5 };

const question = process.argv.slice(2).join(" ").trim();

if (!question) {
  console.error('Write a question: npm run coach:ask -w @training/server -- "your question"');
  process.exitCode = 1;
} else {
  console.log(`--- Model\n${COACH_MODEL}\n`);
  console.log(`--- Instructions\n${COACH_INSTRUCTIONS}\n`);
  console.log(`--- Question\n${question}\n`);

  const start = performance.now();
  try {
    const { text, cut, usage } = await askCoach(question);
    const seconds = ((performance.now() - start) / 1000).toFixed(1);
    const cost =
      (usage.input * PRICE.input + (usage.output + usage.thinking) * PRICE.output) / 1_000_000;

    console.log(`--- Answer${cut ? " (cut off by the length limit)" : ""}\n${text}\n`);
    console.log("--- Cost");
    console.log(`Tokens: ${usage.input} in, ${usage.output} out, ${usage.thinking} thinking`);
    console.log(`Paid tier: $${cost.toFixed(6)}, or $${(cost * 1000).toFixed(2)} for 1,000 like it`);
    console.log(`Time: ${seconds} s`);
  } catch (error) {
    console.error(`--- No answer\n${error instanceof Error ? error.message : error}`);
    // Google's own explanation (a wrong key, over the limit) is in the reply's body.
    if (error instanceof Error && "body" in error) console.error(error.body);
    process.exitCode = 1;
  }
}

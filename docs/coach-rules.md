# Fixed Rules for the Coach

> Status: live (2027-01-02), approved by the owner. The text of the rules is `FIXED_RULES` in `server/src/coach.ts`, which is the source of
> truth. This file explains where their numbers come from.

## Purpose

Short rules, and not documents in the search, for these topics, by the owner's decision: rest between sets, closeness to failure, deload, sore muscles, bulking and
cutting. They are part of the coach's instructions, so they need no search, and the numbers stay the same from one answer to the next. Without
them the model knew these topics, but advised too large a surplus and waiting until soreness is gone.

The cost: they are sent with every model call, also when the question is about something else. They added about 470 tokens to the 5,500 that a call
had. So a rule must be short, and a topic that needs many details belongs in a document.

## Changing a rule

Change the text in the code and the table here together. Check that it agrees with the documents in `server/knowledge/`, because one answer can use both.
Then ask about it with `coach:ask`, in Hebrew and English and in several wordings.

## Where each number comes from

"Ours" is our own advice, and not a finding. All sources were read as abstracts on PubMed, and for Rogerson also parts of the full text.

| Rule | What the sources say | What is ours |
| --- | --- | --- |
| Rest | Strength in trained people needs more than 2 minutes [Grgic 2018]. In 21 trained men 3 minutes beat 1 for strength and the thigh [Schoenfeld 2016]. For growth, a small benefit above 60 seconds and no clear one above 90 [Singer 2024]. 3 to 5 minutes for 1 to 6 reps [ACSM 2009] | The split between compound and isolation |
| Failure | Growth rises closer to failure, and strength hardly depends on it [Robinson 2024]. 1 to 2 reps in reserve grew like failure in 18 trained people, with less fatigue [Refalo 2024]. Failure did not consistently matter [ACSM 2026] | 1 to 3, and which exercises |
| Deload, when | 246 athletes did it every 5.6 weeks on average, give or take 2.3, for about 6 days [Rogerson 2024]. This is what they do, and not proof that it works | By signs and not by the calendar |
| Deload, how | Strength is kept with far fewer sets if the weight stays heavy [Spiering 2021]. A full week off gave a little less strength [Coleman 2024] | Half of the sets |
| Sore muscles | Another hard session 2 to 4 days later did not add damage or slow recovery, but less work was done [Nosaka 2002], [Chen 2000]. A review suggests less intensity for 1 to 2 days after severe soreness [Cheung 2003] | The test in the warm-up |
| Bulk | 10 to 20% above maintenance and 0.25 to 0.5% a week for beginners and intermediates, and less for advanced [Iraki 2019]. A faster gain mostly added fat [Helms 2023] | 5 to 10%, and 0.25% or less. The rule also says that this is about 1% a month, because the coach made 1 to 1.5% of it |
| Cut | 0.5 to 1% a week [Helms 2014a]. 0.7% kept and even added lean mass [Garthe 2011]. Avoid a deficit above 500 [Murphy 2022] | 300 as the lower end, and 0.5% as the aim |
| Protein | 1.6 to 2.2 g per kg [Iraki 2019]. In a cut 2.3 to 3.1 g per kg of lean mass [Helms 2014b] | The ranges per kg of body weight |

## Weak points

- **Deload:** most athletes in the survey also lower the weight (84% in compound exercises), so the model's answer of 10 to 20% less is common practice, and not a
  mistake. No study compared the two ways. The rule follows our progression document.
- **Sore muscles:** both experiments were small, on the elbow flexors of students and not on experienced lifters.
- **300 to 500 calories in a bulk** fits the advice for beginners and intermediates. For advanced lifters the source only says "more conservative".
- **Above about 100 kg,** 0.5% a week needs a deficit of more than 500 calories. The limit of 500 wins, and the loss is slower.

## Compared with the documents

- **Same numbers:** deload, a stuck lift, a deficit of up to 500 and heavy weights in a cut (progression), fewer sets when soreness lasts (volume), and all the
  numbers about food (nutrition, which the coach does not search any more).
- **Closeness to failure:** the volume document says that 2 to 3 reps in reserve are enough, and the progression document 0 to 3. 1 to 3 fits both.
- **Protein is not the same:** the supplement document says that 1.4 to 2 g per kg is enough for most people, and does not mention a cut. A
  question about protein powder can still find it. See "Open questions for B5" in `implementation-plan.md`.

## Sources

- [ACSM 2009]: position stand on progression models. https://doi.org/10.1249/MSS.0b013e3181915670
- [ACSM 2026]: Currier et al., position stand on resistance training. https://doi.org/10.1249/MSS.0000000000003897
- [Grgic 2018]: a review of rest between sets and strength. https://doi.org/10.1007/s40279-017-0788-x
- [Schoenfeld 2016]: an 8-week trial of 1 and 3 minutes of rest. https://doi.org/10.1519/JSC.0000000000001272
- [Singer 2024]: a meta-analysis of rest between sets and growth. https://doi.org/10.3389/fspor.2024.1429789
- [Robinson 2024]: meta-regressions of closeness to failure. https://doi.org/10.1007/s40279-024-02069-2
- [Refalo 2024]: an 8-week trial of failure and reps in reserve. https://doi.org/10.1080/02640414.2024.2321021
- [Rogerson 2024]: a survey of how athletes deload. https://doi.org/10.1186/s40798-024-00691-y
- [Spiering 2021]: a review of maintaining performance. https://doi.org/10.1519/JSC.0000000000003964
- [Coleman 2024]: a trial of a week off. https://doi.org/10.7717/peerj.16777
- [Nosaka 2002]: repeated sessions on a damaged muscle. https://pubmed.ncbi.nlm.nih.gov/11834116/
- [Chen 2000]: the same, after 3 and 6 days. https://doi.org/10.1080/02701367.2000.10608906
- [Cheung 2003]: a review of muscle soreness. https://doi.org/10.2165/00007256-200333020-00005
- [Iraki 2019], [Helms 2014a], [Helms 2014b], [Helms 2023], [Garthe 2011], [Murphy 2022]: listed in `server/knowledge/disconnected/nutrition.md`.

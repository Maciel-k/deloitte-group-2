---
name: budget
description: Check how much of the workshop's $200 API budget has been spent. Use when the user asks about spend, cost, budget, credits or how much is left.
---

# Workshop budget

1. From the repository root, run:
   `node .claude/skills/budget/scripts/usage.mjs --team`
   If the user gives their name and wants to update their entry, add `--save <name>`.
2. Report what the script prints: amount spent, % of budget, amount left, the most expensive model, and whether daily spend is going up.
3. Do not recalculate or adjust the numbers. The script is the source of truth.
4. If the output says "No price for", tell the user which model is missing from budget.config.json.
5. End with one line: this is an estimate from local token counts and list prices; the real figure is the one Deloitte has.
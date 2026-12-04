# Como começar (Gabriel)

1. Crie uma pasta nova, por exemplo `flxpoint-supplier-onboarding`.
2. Copie para dentro dela o `CLAUDE.md` e a pasta `sample-files/` deste kit.
3. Abra o Claude Code nessa pasta, entre em plan mode (Shift+Tab) e cole o prompt abaixo.
4. Revise o plano antes de aprovar. Anote o que você cortar e por quê, porque isso vai para a seção "What I left out and why" e para o vídeo.

---

## Prompt para colar

```
Read CLAUDE.md in full and look at every file in sample-files/. Then fetch the Flxpoint reference docs listed in section 1 (at least the Shopify app guide, the SFTP guide and "how to add and configure a source") and note anything that changes the flow design, especially how a Shopify-connected supplier receives orders and returns tracking.

Then give me a plan, without writing code yet:
1. The screen list for the reseller console and the supplier setup, in the order a demo would show them, with one line on the job of each screen.
2. The data model for suppliers, invites, connection, mapping, issues and steps, plus the seed data (Saltmarsh, Ridgeline, Summit and 3 or 4 more fictional suppliers in different stages).
3. How the CSV parsing and the validation rules will work, listing each planted problem in the Ridgeline file and the Saltmarsh price list and the exact plain-English message and suggested fix the user will see.
4. The build order following the priority in section 5, with a checkpoint after each part where I can review it in the browser.
5. A first draft of the "What I left out and why" list.
6. Anything in the brief you think is wrong or that you would cut, and why.

Stack: Vite + React + TypeScript + Tailwind, client-side state with a reset, deploy to Vercel. Desktop first. All UI copy in English.
```

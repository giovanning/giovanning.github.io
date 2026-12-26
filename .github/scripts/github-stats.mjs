// Busca as contribuições do GitHub e grava data/github.json, lido pelo index.html.
// Roda no GitHub Actions (.github/workflows/github-stats.yml).
import { mkdir, writeFile } from 'node:fs/promises';

const LOGIN = process.env.GH_LOGIN;
const TOKEN = process.env.GITHUB_TOKEN;
const OUTPUT = 'data/github.json';
const WEEKS_SHOWN = 16;

if (!LOGIN || !TOKEN) throw new Error('Defina GH_LOGIN e GITHUB_TOKEN.');

const LEVELS = { NONE: 0, FIRST_QUARTILE: 1, SECOND_QUARTILE: 2, THIRD_QUARTILE: 3, FOURTH_QUARTILE: 4 };

const query = `query ($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount contributionLevel } }
      }
    }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: { Authorization: `bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ query, variables: { login: LOGIN } }),
});
if (!res.ok) throw new Error(`GitHub respondeu ${res.status}: ${await res.text()}`);
const body = await res.json();
if (body.errors) throw new Error(JSON.stringify(body.errors));

const calendar = body.data.user.contributionsCollection.contributionCalendar;
const days = calendar.weeks.flatMap(w => w.contributionDays);

let longest = 0;
let run = 0;
for (const d of days) {
  run = d.contributionCount > 0 ? run + 1 : 0;
  longest = Math.max(longest, run);
}

// O dia de hoje ainda não terminou: se estiver zerado, conta a partir de ontem.
let i = days.length - 1;
if (days[i].contributionCount === 0) i--;
let current = 0;
while (i >= 0 && days[i].contributionCount > 0) { current++; i--; }

const stats = {
  updatedAt: new Date().toISOString(),
  totalLastYear: calendar.totalContributions,
  currentStreak: current,
  longestStreak: longest,
  activeDays90: days.slice(-90).filter(d => d.contributionCount > 0).length,
  // [data, quantidade, intensidade 0-4], começando sempre em um domingo
  days: calendar.weeks.slice(-WEEKS_SHOWN).flatMap(w => w.contributionDays)
    .map(d => [d.date, d.contributionCount, LEVELS[d.contributionLevel] ?? 0]),
};

await mkdir('data', { recursive: true });
await writeFile(OUTPUT, JSON.stringify(stats) + '\n');
console.log(`${stats.totalLastYear} contribuições, streak ${current}, recorde ${longest}`);

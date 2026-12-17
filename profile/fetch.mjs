import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN nao definido - pulando fetch (usando sample data no render).');
  process.exit(0);
}

const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        totalContributions
        weeks { contributionDays { date contributionCount } }
      }
    }
    repositories(first: 100, ownerAffiliations: OWNER, isFork: false) {
      nodes { name stargazerCount primaryLanguage { name } }
    }
    followers { totalCount }
  }
}`;

const res = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json'
  },
  body: JSON.stringify({ query, variables: { login: process.env.GH_LOGIN || 'JPauloNGA' } })
});
const json = await res.json();
if (json.errors) { console.error(json.errors); process.exit(1); }

const out = 'profile/data/github.json';
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(json.data.user, null, 2));
console.log('Dados salvos em', out);

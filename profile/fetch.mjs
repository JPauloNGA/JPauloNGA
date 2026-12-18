import { writeFile, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const token = process.env.GITHUB_TOKEN;
if (!token) {
  console.log('GITHUB_TOKEN nao definido - pulando fetch (usando sample data no render).');
  process.exit(0);
}

const login = process.env.GH_LOGIN || 'JPauloNGA';

// Repositorios a consultar: todos os repos publicos do usuario (retornados pela q1)
// + o proprio repo de perfil. Nao precisa listar projetos no config.json.
let config = {};
try {
  config = JSON.parse((await import('node:fs/promises')).readFile('profile/config.json', 'utf8'));
} catch {}
import { readFileSync } from 'node:fs';
try { config = JSON.parse(readFileSync('profile/config.json', 'utf8')); } catch {}

// repos sera preenchido depois da q1 (user.repositories.nodes)
let repos = [];

// Query 1: dados gerais (contribuicoes, repos, followers)
const q1 = `query($login: String!) {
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

// Query 2: ultimos commits de cada repo (defaultBranchRef)
const q2 = `query($login: String!, $repo: String!) {
  repository(owner: $login, name: $repo) {
    defaultBranchRef {
      target {
        ... on Commit {
          history(first: 5) {
            nodes { messageHeadline committedDate oid }
          }
        }
      }
    }
  }
}`;

async function gql(query, variables) {
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query, variables })
  });
  const json = await res.json();
  if (json.errors) { console.error(json.errors); process.exit(1); }
  return json.data;
}

const d1 = await gql(q1, { login });
const user = d1.user;

// Preenche repos com todos os repositorios do usuario (publicos + perfil)
repos = (user.repositories?.nodes || []).map(r => r.name).filter(Boolean);
if (!repos.includes(login)) repos.push(login);
console.log('Repos consultados:', repos.length, repos.join(', '));

// Busca commits de cada repo e junta numa lista unica ordenada por data
let allCommits = [];
for (const repo of repos) {
  try {
    const d2 = await gql(q2, { login, repo });
    const nodes = d2.repository?.defaultBranchRef?.target?.history?.nodes || [];
    for (const n of nodes) {
      allCommits.push({
        message: n.messageHeadline,
        date: n.committedDate,
        oid: n.oid.slice(0, 7),
        repo
      });
    }
  } catch (e) {
    console.error('Repo falhou:', repo, e.message);
  }
}

// Ordena por data desc e pega os 8 mais recentes
allCommits.sort((a, b) => new Date(b.date) - new Date(a.date));
allCommits = allCommits.slice(0, 8);

user.recentCommits = allCommits;

const out = 'profile/data/github.json';
await mkdir(dirname(out), { recursive: true });
await writeFile(out, JSON.stringify(user, null, 2));
console.log('Dados salvos em', out, '- commits:', allCommits.length);

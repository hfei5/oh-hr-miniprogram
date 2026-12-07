const fs = require('fs');
const path = require('path');

const root = path.dirname(__dirname);
const src = fs.readFileSync(path.join(root, 'utils', 'data.js'), 'utf8');

function extract(name) {
    const start = src.indexOf('const ' + name + ' = ');
    if (start < 0) throw new Error('not found ' + name);
    const bracket = src.indexOf('=', start) + 1;
    const i = src.indexOf('[', bracket);
    let depth = 0;
    let end = -1;
    let inStr = false;
    let quote = '';
    for (let k = i; k < src.length; k += 1) {
        const c = src[k];
        if (inStr) {
            if (c === quote && src[k - 1] !== '\\') inStr = false;
            continue;
        }
        if (c === '"' || c === "'") { inStr = true; quote = c; continue; }
        if (c === '[') depth += 1;
        else if (c === ']') { depth -= 1; if (depth === 0) { end = k + 1; break; } }
    }
    return eval(src.slice(i, end));
}

const jobs = extract('SEED_JOBS');
const companies = extract('SEED_COMPANIES');

function q(value) {
    return "'" + String(value).replace(/'/g, "''") + "'";
}

const jobRows = jobs.map(function (job) {
    const owner = job.companyId === 'c001' ? 'u_recruiter' : '';
    return '(' + q(job.id) + ', ' + q(owner) + ', ' + q(JSON.stringify(job)) + '::jsonb)';
}).join(',\n');

const companyRows = companies.map(function (company) {
    return '(' + q(company.id) + ', ' + q(JSON.stringify(company)) + '::jsonb)';
}).join(',\n');

fs.writeFileSync(path.join(__dirname, 'seed_jobs.sql'),
    'INSERT INTO jobs (id, owner_id, data) VALUES\n' + jobRows + '\nON CONFLICT (id) DO NOTHING;\n');
fs.writeFileSync(path.join(__dirname, 'seed_companies.sql'),
    'INSERT INTO companies (id, data) VALUES\n' + companyRows + '\nON CONFLICT (id) DO NOTHING;\n');

console.log('jobs=' + jobs.length + ' companies=' + companies.length);

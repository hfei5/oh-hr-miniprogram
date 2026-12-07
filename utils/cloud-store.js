// 云端同步引擎：在云端数据库与本地缓存之间做双向同步。
// 公开数据（职位、企业）全员共享；私有数据（投递、收藏、资料）由服务端 RLS 按登录身份隔离。
// 所有云端调用都容错：预览环境无登录/无网络时静默降级为纯本地，不影响页面交互。
const { cloud } = require('./cloud');
const { createTableAccess } = require('./workbuddy-data-access');

function parseJson(value, fallback) {
    if (value && typeof value === 'object') return value;
    if (typeof value === 'string') {
        try { return JSON.parse(value); } catch (error) { return fallback; }
    }
    return fallback;
}

const jobsAccess = createTableAccess(cloud, {
    table: 'jobs',
    columns: ['id', 'owner_id', 'data', 'created_at'],
    fromRow: function (row) {
        const payload = parseJson(row.data, {});
        const item = Object.assign({}, payload);
        item.id = row.id;
        item.ownerId = row.owner_id || '';
        item.cloudId = row.id;
        return item;
    }
});

const companiesAccess = createTableAccess(cloud, {
    table: 'companies',
    columns: ['id', 'data'],
    fromRow: function (row) {
        const item = Object.assign({}, parseJson(row.data, {}));
        item.id = row.id;
        return item;
    }
});

const applicationsAccess = createTableAccess(cloud, {
    table: 'applications',
    columns: ['id', 'applicant_id', 'applicant_name', 'job_id', 'job_owner_id', 'job_title', 'company', 'company_id', 'status', 'applied_at', 'handled_at', 'extra'],
    fromRow: function (row) {
        const extra = parseJson(row.extra, {});
        const item = {
            id: row.id,
            cloudId: row.id,
            applicantId: row.applicant_id || '',
            applicantName: row.applicant_name || '',
            jobId: row.job_id || '',
            jobOwnerId: row.job_owner_id || '',
            jobTitle: row.job_title || '',
            company: row.company || '',
            companyId: row.company_id || '',
            status: row.status || 'submitted',
            appliedAt: row.applied_at || '',
            handledAt: row.handled_at || '',
            salary: extra.salary || '',
            jobExtra: extra
        };
        return item;
    },
    toRow: function (item) {
        return {
            applicant_id: item.applicantId || '',
            applicant_name: item.applicantName || '',
            job_id: item.jobId || '',
            job_owner_id: item.jobOwnerId || '',
            job_title: item.jobTitle || '',
            company: item.company || '',
            company_id: item.companyId || '',
            status: item.status || 'submitted',
            applied_at: item.appliedAt || '',
            handled_at: item.handledAt || '',
            extra: JSON.stringify({
                salary: item.salary || '',
                jobId: item.jobId || '',
                jobTitle: item.jobTitle || '',
                status: item.status || 'submitted'
            })
        };
    }
});

const favoritesAccess = {
    list: function () {
        return Promise.resolve(cloud.database.from('favorites').select('job_id,owner_id'))
            .then(function (result) {
                const rows = Array.isArray(result && result.data) ? result.data : [];
                return { data: rows.map(function (r) { return { jobId: r.job_id, ownerId: r.owner_id }; }), error: result ? result.error : null };
            })
            .catch(function (error) { return { data: [], error: error }; });
    },
    create: function (jobId) {
        return Promise.resolve(cloud.database.from('favorites').insert({ job_id: jobId }).select('id,job_id'))
            .then(function (result) { return { data: result && result.data, error: result ? result.error : null }; })
            .catch(function (error) { return { data: null, error: error }; });
    },
    remove: function (jobId) {
        return Promise.resolve(cloud.database.from('favorites').delete().eq('job_id', jobId).select('id'))
            .then(function (result) { return { data: result && result.data, error: result ? result.error : null }; })
            .catch(function (error) { return { data: null, error: error }; });
    }
};

const profilesAccess = {
    upsert: function (profile, role) {
        const row = {
            nickname: profile.nickname || '',
            intro: profile.intro || '',
            avatar_path: profile.avatarPath || '',
            skills: JSON.stringify(Array.isArray(profile.skills) ? profile.skills : []),
            role: role || 'seeker'
        };
        return Promise.resolve(cloud.database.from('profiles').upsert(row, { onConflict: 'owner_id' }).select('id,owner_id'))
            .then(function (result) { return { data: result && result.data, error: result ? result.error : null }; })
            .catch(function (error) { return { data: null, error: error }; });
    },
    list: function () {
        return Promise.resolve(cloud.database.from('profiles').select('owner_id,nickname,intro,avatar_path,skills,role'))
            .then(function (result) { return { data: Array.isArray(result && result.data) ? result.data : [], error: result ? result.error : null }; })
            .catch(function (error) { return { data: [], error: error }; });
    }
};

let sessionCache = null;

function getSession() {
    return Promise.resolve(cloud.auth.getSession())
        .then(function (result) {
            if (result && !result.error && result.data && result.data.session) return result.data.session;
            return null;
        })
        .catch(function () { return null; });
}

function isSignedIn() {
    return getSession().then(function (session) { return !!session; });
}

// 从云端拉取共享数据；未登录时只拉公开表。返回可用于覆盖本地缓存的快照。
function pull() {
    const snapshot = { jobs: null, companies: null, applications: null, favorites: null, signedIn: false };
    return Promise.resolve(jobsAccess.list())
        .then(function (res) {
            if (!res.error && Array.isArray(res.data) && res.data.length > 0) snapshot.jobs = res.data;
            return companiesAccess.list();
        })
        .then(function (res) {
            if (!res.error && Array.isArray(res.data) && res.data.length > 0) snapshot.companies = res.data;
            return getSession();
        })
        .then(function (session) {
            if (!session) return null;
            snapshot.signedIn = true;
            return applicationsAccess.list();
        })
        .then(function (res) {
            if (res && !res.error && Array.isArray(res.data)) snapshot.applications = res.data;
            return favoritesAccess.list();
        })
        .then(function (res) {
            if (res && !res.error && Array.isArray(res.data)) snapshot.favorites = res.data.map(function (r) { return r.jobId; });
            return snapshot;
        })
        .catch(function () { return snapshot; });
}

function pushJob(job) {
    if (!job) return Promise.resolve(false);
    const payload = Object.assign({}, job);
    delete payload.cloudId;
    delete payload.ownerId;
    payload.id = job.id || ('j' + Date.now());
    return Promise.resolve(jobsAccess.create(payload))
        .then(function (res) { return !res.error; })
        .catch(function () { return false; });
}

function deleteJob(jobId) {
    if (!jobId) return Promise.resolve(false);
    return Promise.resolve(jobsAccess.remove(jobId))
        .then(function (res) { return !res.error; })
        .catch(function () { return false; });
}

function pushApplication(application) {
    if (!application || !application.id) return Promise.resolve(false);
    return Promise.resolve(applicationsAccess.create(application))
        .then(function (res) { return !res.error; })
        .catch(function () { return false; });
}

function updateApplication(cloudId, status, salary) {
    if (!cloudId) return Promise.resolve(false);
    return Promise.resolve(applicationsAccess.update(cloudId, { status: status, salary: salary }))
        .then(function (res) { return !res.error; })
        .catch(function () { return false; });
}

function addFavorite(jobId) {
    if (!jobId) return Promise.resolve(false);
    return favoritesAccess.create(jobId).then(function (res) { return !res.error; }).catch(function () { return false; });
}

function removeFavorite(jobId) {
    if (!jobId) return Promise.resolve(false);
    return favoritesAccess.remove(jobId).then(function (res) { return !res.error; }).catch(function () { return false; });
}

function pushProfile(profile, role) {
    if (!profile) return Promise.resolve(false);
    return profilesAccess.upsert(profile, role).then(function (res) { return !res.error; }).catch(function () { return false; });
}

async function signInWithWechat() {
    return new Promise(function (resolve) {
        wx.login({
            success: function (res) {
                if (!res.code) { resolve({ data: null, error: { message: '微信登录失败' } }); return; }
                let appid = '';
                try { appid = wx.getAccountInfoSync().miniProgram.appId; } catch (error) { appid = ''; }
                if (!appid) { resolve({ data: null, error: { message: '无法获取小程序 AppID' } }); return; }
                Promise.resolve(cloud.auth.signInWithWechat(res.code, appid))
                    .then(function (result) { sessionCache = result && result.data ? result.data.session : null; resolve(result); })
                    .catch(function (error) { resolve({ data: null, error: { message: error.message || '登录失败' } }); });
            },
            fail: function (error) { resolve({ data: null, error: { message: error.errMsg || '微信登录失败' } }); }
        });
    });
}

function signOut() {
    return Promise.resolve(cloud.auth.signOut())
        .then(function () { sessionCache = null; return true; })
        .catch(function () { return false; });
}

module.exports = {
    isSignedIn: isSignedIn,
    getSession: getSession,
    pull: pull,
    pushJob: pushJob,
    deleteJob: deleteJob,
    pushApplication: pushApplication,
    updateApplication: updateApplication,
    addFavorite: addFavorite,
    removeFavorite: removeFavorite,
    pushProfile: pushProfile,
    signInWithWechat: signInWithWechat,
    signOut: signOut
};

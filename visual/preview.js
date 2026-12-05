const postings = [
    {
        id: "imaging", title: "Research Assistant, Medical Imaging", lab: "Computational Imaging Lab",
        department: "Computer Science", topic: "Medical imaging", term: "Spring 2027", compensation: "Paid",
        hours: 10, deadline: "2027-01-15", posted: "2026-12-01", pi: "Dr. Priya Shah",
        description: "Assist with preprocessing MRI datasets and evaluating segmentation models. You’ll work with a graduate mentor to run experiments and summarize results for weekly lab meetings.",
        prerequisites: "Introductory programming in Python. Prior experience with image analysis is helpful.",
        publications: ["Measuring Segmentation Reliability in Clinical MRI", "Evaluating Models Across Imaging Sites"]
    },
    {
        id: "clinical", title: "Clinical Data Intern", lab: "Health Data Lab",
        department: "Biomedical Engineering", topic: "Machine learning", term: "Spring 2027", compensation: "Paid",
        hours: 6, deadline: "2027-01-20", posted: "2026-12-03", pi: "Dr. Morgan Patel",
        description: "Help clean de-identified clinical data and prepare summary tables for a research study.",
        prerequisites: "Introductory statistics and experience working with spreadsheets or Python.",
        publications: ["Longitudinal Data Quality in Clinical Studies"]
    },
    {
        id: "robotics", title: "Robotics Lab Assistant", lab: "Autonomous Systems Lab",
        department: "Computer Science", topic: "Robotics", term: "Spring 2027", compensation: "Credit",
        hours: 8, deadline: "2027-01-25", posted: "2026-11-21", pi: "Dr. Priya Shah",
        description: "Run reproducible simulations and help compare planning strategies for mobile robots.",
        prerequisites: "Comfort with programming and basic data structures.",
        publications: ["Simulating Autonomous Navigation", "Robust Planning in Dynamic Scenes", "Comparing Sensor Fusion Strategies"]
    },
    {
        id: "models", title: "Model Evaluation Research Intern", lab: "Learning Systems Lab",
        department: "Data Science", topic: "Machine learning", term: "Summer 2027", compensation: "Credit",
        hours: 12, deadline: "2027-02-05", posted: "2026-12-04", pi: "Dr. Alex Rivera",
        description: "Compare model performance across datasets and document differences in an evaluation notebook.",
        prerequisites: "An introductory machine learning course or equivalent project experience.",
        publications: ["Model Evaluation Across Changing Datasets"]
    }
];

const people = [
    { id: "priya", name: "Dr. Priya Shah", initials: "PS", role: "faculty", department: "Computer Science", labs: ["imaging", "robotics"] },
    { id: "alex", name: "Dr. Alex Rivera", initials: "AR", role: "faculty", department: "Data Science", labs: ["models"] },
    { id: "morgan", name: "Dr. Morgan Patel", initials: "MP", role: "faculty", department: "Biomedical Engineering", labs: ["clinical"] },
    { id: "maya", name: "Maya Chen", initials: "MC", role: "student", major: "Computer Science", year: 3 },
    { id: "jordan", name: "Jordan Lewis", initials: "JL", role: "student", major: "Data Science", year: 2 },
    { id: "nina", name: "Nina Taylor", initials: "NT", role: "student", major: "Biology", year: 4 }
];

const byId = id => document.getElementById(id);
const all = selector => [...document.querySelectorAll(selector)];
const formatDate = value => new Intl.DateTimeFormat("en-US", { dateStyle: "medium" }).format(new Date(`${value}T12:00:00`));
const postingFilters = byId("posting-filters");
const directoryFilters = byId("directory-filters");
const facultyForm = byId("faculty-posting-form");
let role = "student";
let selectedPosting = "imaging";
let toastTimer;

function notify(message) {
    const toast = byId("toast");
    toast.textContent = `Design preview · ${message}`;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { toast.hidden = true; }, 4200);
}

function publicationList(publications) {
    return `<ol class="publication-list">${publications.map(title => `<li>${title}</li>`).join("")}</ol>`;
}

function renderPostingDetail(posting) {
    const detail = byId("posting-detail");
    if (!posting) {
        detail.innerHTML = '<p class="empty">Clear or adjust the filters to see a posting.</p>';
        return;
    }
    detail.innerHTML = `
        <h2>${posting.title}</h2>
        <p class="detail-meta"><a href="#lab/${posting.id}">${posting.lab}</a> · ${posting.department} · ${posting.pi}</p>
        <div class="badges"><span class="badge">${posting.term}</span><span class="badge green">${posting.compensation}</span><span class="badge">${posting.hours} hrs/week</span><span class="badge">Deadline ${formatDate(posting.deadline)}</span></div>
        ${role === "student" ? '<div class="actions"><button class="button primary" data-open="apply-dialog">Apply Now</button><button class="button secondary" data-demo="Save posting previewed.">Save Posting</button></div>' : ""}
        <div class="detail-sections">
            <section><h3>About the Project</h3><p>${posting.description}</p></section>
            <section><h3>Prerequisites</h3><p>${posting.prerequisites}</p></section>
            <section><h3>Recent Publications</h3>${publicationList(posting.publications)}</section>
        </div>`;
}

function renderPostings() {
    const filters = Object.fromEntries(new FormData(postingFilters));
    const query = filters.query.trim().toLowerCase();
    const orders = {
        deadline: (first, second) => first.deadline.localeCompare(second.deadline),
        newest: (first, second) => second.posted.localeCompare(first.posted),
        publications: (first, second) => second.publications.length - first.publications.length
    };
    const results = postings.filter(posting => {
        const text = `${posting.title} ${posting.lab} ${posting.department} ${posting.topic}`.toLowerCase();
        return text.includes(query) && ["department", "topic", "term", "compensation"].every(key => (
            !filters[key] || filters[key] === posting[key]
        ));
    }).sort(orders[filters.sort]);
    const selection = results.find(posting => posting.id === selectedPosting) ?? results[0];
    selectedPosting = selection?.id;
    byId("posting-count").textContent = `${results.length} ${results.length === 1 ? "opportunity" : "opportunities"}`;
    byId("posting-list").innerHTML = results.length ? results.map(posting => `
        <button class="posting-card" data-select-posting="${posting.id}" aria-pressed="${posting.id === selectedPosting}" aria-controls="posting-detail">
            <strong>${posting.title}</strong><small>${posting.lab}</small>
            <span class="badges"><span class="badge green">${posting.compensation}</span><span class="badge">${posting.hours} hrs/week</span></span>
            <small>Apply by ${formatDate(posting.deadline)}</small>
        </button>`).join("") : '<p class="empty surface">No postings match these filters.</p>';
    renderPostingDetail(selection);
}

function personSubtitle(person) {
    return person.department ?? `${person.major} · Year ${person.year}`;
}

function renderDirectory() {
    const fields = directoryFilters.elements;
    const selectedRole = fields.role.value;
    fields.department.disabled = selectedRole === "student";
    if (fields.department.disabled) fields.department.value = "";
    const query = fields.query.value.trim().toLowerCase();
    const results = people.filter(person => (
        (!selectedRole || person.role === selectedRole) &&
        (!fields.department.value || person.department === fields.department.value) &&
        `${person.name} ${personSubtitle(person)}`.toLowerCase().includes(query)
    ));
    byId("people-count").textContent = `${results.length} ${results.length === 1 ? "person" : "people"}`;
    byId("people-list").innerHTML = [["faculty", "Faculty"], ["student", "Students"]].map(([key, title]) => {
        const group = results.filter(person => person.role === key);
        if (!group.length) return "";
        return `<section class="person-group"><h2>${title}</h2><div class="person-grid">${group.map(person => `
            <a class="surface person-card" href="#person/${person.id}"><span class="avatar ${key}" aria-hidden="true">${person.initials}</span>
            <span><strong>${person.name}</strong><small>${personSubtitle(person)}</small></span><span class="arrow" aria-hidden="true">›</span></a>`).join("")}</div></section>`;
    }).join("") || '<p class="empty surface">No people match these filters.</p>';
}

function renderPerson(id) {
    const person = people.find(item => item.id === id);
    if (!person) return false;
    const labs = postings.filter(posting => person.labs?.includes(posting.id));
    byId("person").innerHTML = `
        <a href="#directory" class="back-link">← Back to Directory</a>
        <div class="page-header identity"><span class="avatar ${person.role}" aria-hidden="true">${person.initials}</span>
        <div><h1>${person.name}</h1><p>${personSubtitle(person)}</p></div></div>
        ${labs.length ? `<div class="dashboard-grid">
            <article class="surface panel"><h2>Research Labs</h2>${labs.map(lab => `<div class="list-row"><a href="#lab/${lab.id}">${lab.lab}</a></div>`).join("")}</article>
            <article class="surface panel"><h2>Publications</h2>${publicationList(labs.flatMap(lab => lab.publications))}</article>
        </div>` : `<article class="surface panel"><h2>Academic Details</h2><dl class="data-list"><div><dt>Major</dt><dd>${person.major}</dd></div><div><dt>Year</dt><dd>${person.year}</dd></div></dl></article>`}`;
    return true;
}

function renderLab(id) {
    const posting = postings.find(item => item.id === id);
    if (!posting) return false;
    const pi = people.find(person => person.name === posting.pi);
    byId("lab").innerHTML = `
        <a href="#browse" class="back-link">← Back to Browse Postings</a>
        <header class="page-header"><h1>${posting.lab}</h1><p>${posting.department}</p></header>
        <div class="dashboard-grid">
            <article class="surface panel"><h2>Lab Information</h2><dl class="data-list"><div><dt>Research topic</dt><dd>${posting.topic}</dd></div><div><dt>Principal investigator</dt><dd><a href="#person/${pi.id}">${pi.name}</a></dd></div></dl></article>
            <div class="stack"><article class="surface panel"><h2>Recent Publications</h2>${publicationList(posting.publications)}</article>
                <article class="surface panel"><h2>Open Postings</h2><a href="#browse" data-posting-link="${posting.id}">${posting.title}</a></article></div>
        </div>`;
    return true;
}

function setDeadlineError(message) {
    const feedback = byId("deadline-error");
    feedback.hidden = !message;
    feedback.textContent = message;
    facultyForm.elements.deadline.setAttribute("aria-invalid", String(Boolean(message)));
}

function setupPostingForm(edit) {
    facultyForm.reset();
    setDeadlineError("");
    byId("form-title").textContent = edit ? "Edit Research Posting" : "Add Research Posting";
    byId("posting-submit").textContent = edit ? "Save Changes" : "Publish Posting";
    if (!edit) return;
    const sample = postings[0];
    for (const key of ["title", "term", "compensation", "hours", "deadline", "description", "prerequisites"]) {
        facultyForm.elements[key].value = sample[key];
    }
}

function renderRoute({ focus = false } = {}) {
    let [route = "browse", id] = location.hash.slice(1).split("/");
    if (!route) route = "browse";
    document.querySelector(".account-menu").open = false;
    if (route === "student" && role === "faculty") route = "faculty";
    if (["faculty", "new-posting", "edit-posting"].includes(route) && role === "student") route = "student";
    let screen = route;
    if (route === "person" && !renderPerson(id)) screen = "directory";
    if (route === "lab" && !renderLab(id)) screen = "browse";
    if (["new-posting", "edit-posting"].includes(route)) {
        screen = "posting-form";
        setupPostingForm(route === "edit-posting");
    }
    const auth = ["login", "register"].includes(route);
    if (auth) {
        const register = route === "register";
        screen = "login";
        byId("auth-title").textContent = register ? "Create your account" : "Sign in";
        byId("auth-intro").textContent = `Use your UVA Google account to ${register ? "register" : "sign in"}.`;
        byId("auth-switch").innerHTML = register ? 'Already registered? <a href="#login">Sign in</a>' : 'New here? <a href="#register">Create an account</a>';
    }
    if (!byId(screen)?.hasAttribute("data-screen")) screen = "browse";
    if (screen === "browse") renderPostings();
    if (screen === "directory") renderDirectory();
    const faculty = role === "faculty";
    byId("settings-name").textContent = faculty ? "Dr. Priya Shah" : "Maya Chen";
    byId("settings-email").textContent = faculty ? "ps@example.org" : "mc@example.org";
    byId("settings-role").textContent = faculty ? "Faculty" : "Student";
    byId("account-initials").textContent = faculty ? "PS" : "MC";
    byId("site-header").hidden = auth;
    all("[data-screen]").forEach(section => { section.hidden = section.id !== screen; });
    const activeNav = { "posting-form": "faculty", person: "directory", lab: "browse" }[screen] ?? screen;
    all("[data-nav]").forEach(link => {
        const item = link.dataset.nav;
        link.hidden = (item === "student" && faculty) || (item === "faculty" && !faculty);
        if (item === activeNav) link.setAttribute("aria-current", "page");
        else link.removeAttribute("aria-current");
    });
    if (focus) {
        byId("main").focus({ preventScroll: true });
        window.scrollTo(0, 0);
    }
}

postingFilters.addEventListener("input", renderPostings);
postingFilters.addEventListener("reset", () => setTimeout(renderPostings, 0));
directoryFilters.addEventListener("input", renderDirectory);
for (const filterForm of [postingFilters, directoryFilters]) {
    filterForm.addEventListener("submit", event => event.preventDefault());
}

facultyForm.elements.deadline.addEventListener("input", () => setDeadlineError(""));
facultyForm.addEventListener("submit", event => {
    event.preventDefault();
    const today = new Date();
    today.setMinutes(today.getMinutes() - today.getTimezoneOffset());
    if (facultyForm.elements.deadline.value < today.toISOString().slice(0, 10)) {
        setDeadlineError("Deadline cannot be in the past.");
        facultyForm.elements.deadline.focus();
        return;
    }
    notify("Posting form previewed.");
});

document.addEventListener("click", event => {
    const action = event.target.closest("[data-preview-role], [data-select-posting], [data-posting-link], [data-open], [data-close], [data-demo]");
    if (!action) return;
    if (action.hasAttribute("data-preview-role")) {
        role = action.dataset.previewRole;
        all("[data-preview-role]").forEach(button => button.setAttribute("aria-pressed", String(button === action)));
        const home = role === "faculty" ? "faculty" : "browse";
        if (location.hash === `#${home}`) renderRoute();
        else location.hash = home;
    } else if (action.hasAttribute("data-select-posting")) {
        selectedPosting = action.dataset.selectPosting;
        all("[data-select-posting]").forEach(button => button.setAttribute("aria-pressed", String(button === action)));
        renderPostingDetail(postings.find(posting => posting.id === selectedPosting));
        if (window.matchMedia("(max-width: 760px)").matches) byId("posting-detail").scrollIntoView({ block: "start" });
    } else if (action.hasAttribute("data-posting-link")) {
        selectedPosting = action.dataset.postingLink;
        postingFilters.reset();
        if (location.hash === "#browse") renderPostings();
    } else if (action.hasAttribute("data-open")) {
        byId(action.dataset.open).showModal();
    } else if (action.hasAttribute("data-close")) {
        action.closest("dialog").close();
    } else {
        notify(action.dataset.demo);
    }
});

for (const form of all("[data-preview-submit]")) {
    form.addEventListener("submit", event => {
        event.preventDefault();
        form.closest("dialog")?.close();
        form.reset();
        notify(form.dataset.previewSubmit);
    });
}

byId("continue-preview").addEventListener("click", () => {
    location.hash = role === "faculty" ? "faculty" : "browse";
    notify("Sample sign-in complete.");
});

document.querySelector(".skip-link").addEventListener("click", event => {
    event.preventDefault();
    byId("main").focus();
});

window.addEventListener("hashchange", () => renderRoute({ focus: true }));
renderRoute();

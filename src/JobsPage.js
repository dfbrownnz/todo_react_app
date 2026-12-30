import { useEffect, useMemo, useState } from 'react';
import {
	Alert,
	Anchor,
	Badge,
	Card,
	Checkbox,
	Container,
	Group,
	MultiSelect,
	Pagination,
	ScrollArea,
	Select,
	Table,
	Tabs,
	Text,
	TextInput,
	Title,
} from '@mantine/core';
import { currentMonth, limitFor, monthlyPlan, sentThisMonth } from './jobPlan';

const PAGE_SIZE = 20;
const STATUS_OPTIONS = [
	'Please Apply',
	'Applied',
	'Interviewing',
	'Offer',
	'Rejected',
	'Not Applicable',
];

async function fetchJson(url, options) {
	const res = await fetch(url, options);
	const body = await res.json();
	if (!res.ok) throw new Error(body.error || `HTTP ${res.status}`);
	return body;
}

function scoreColor(score) {
	if (score >= 75) return 'green';
	return score >= 50 ? 'yellow' : 'gray';
}

function JobLink({ job }) {
	return job.url ? (
		<Anchor href={job.url} target='_blank' rel='noreferrer' size='sm'>
			{job.title}
		</Anchor>
	) : (
		<Text size='sm'>{job.title}</Text>
	);
}

function FitDetails({ fit }) {
	const details = [
		fit.role || 'No target role in title',
		fit.location.label,
		fit.matchedSkills.join(', '),
		!fit.hasDescription && 'title only',
		fit.avoided && `avoid: ${fit.avoided}`,
	];
	return (
		<Text size='xs' color='dimmed'>
			{details.filter(Boolean).join(' · ')}
		</Text>
	);
}

function StatusSelect({ job, status, onChange }) {
	return (
		<select
			aria-label={`Status for ${job.title}`}
			value={status || ''}
			onChange={e => onChange(job, { status: e.target.value })}>
			<option value=''>-- Select --</option>
			{STATUS_OPTIONS.map(s => (
				<option key={s} value={s}>
					{s}
				</option>
			))}
		</select>
	);
}

function MonthPlan({ plan, applications, onChange }) {
	if (!plan.length) {
		return <Text color='dimmed'>No suggestions in this file.</Text>;
	}
	return plan.map(({ company, limit, sent, picks }) => (
		<Card withBorder key={company} mb='sm'>
			<Group position='apart' mb='xs'>
				<Text weight='bold'>{company}</Text>
				<Badge color={sent > limit ? 'red' : sent === limit ? 'orange' : 'blue'}>
					{sent}
					{Number.isFinite(limit) ? ` of ${limit}` : ''} sent this month
				</Badge>
			</Group>
			{picks.length === 0 && (
				<Text size='sm' color='dimmed'>
					Monthly limit reached.
				</Text>
			)}
			{picks.map(job => (
				<Group key={job.key} position='apart' noWrap mt='xs'>
					<Group noWrap>
						<Badge color={scoreColor(job.fit.score)}>{job.fit.score}</Badge>
						<div>
							<JobLink job={job} />
							<FitDetails fit={job.fit} />
						</div>
					</Group>
					<StatusSelect
						job={job}
						status={applications[job.key]?.status}
						onChange={onChange}
					/>
				</Group>
			))}
		</Card>
	));
}

function AllJobs({ jobs, applications, onChange }) {
	const [companies, setCompanies] = useState([]);
	const [search, setSearch] = useState('');
	const [hideElsewhere, setHideElsewhere] = useState(true);
	const [hideHandled, setHideHandled] = useState(true);
	const [page, setPage] = useState(1);

	const companyOptions = useMemo(() => {
		const counts = {};
		jobs.forEach(j => (counts[j.company] = (counts[j.company] || 0) + 1));
		return Object.keys(counts)
			.sort((a, b) => a.localeCompare(b))
			.map(c => ({ value: c, label: `${c} (${counts[c]})` }));
	}, [jobs]);

	const filtered = useMemo(() => {
		const text = search.trim().toLowerCase();
		return jobs.filter(j => {
			const status = applications[j.key]?.status;
			return (
				(!companies.length || companies.includes(j.company)) &&
				(!hideElsewhere || j.fit.location.kind !== 'elsewhere') &&
				(!hideHandled || !status || status === 'Please Apply') &&
				(!text || `${j.title} ${j.summary}`.toLowerCase().includes(text))
			);
		});
	}, [jobs, applications, companies, search, hideElsewhere, hideHandled]);

	const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
	// Setting a status can shrink the list while the last page is open.
	const shownPage = Math.min(page, pageCount);
	const pageRows = filtered.slice((shownPage - 1) * PAGE_SIZE, shownPage * PAGE_SIZE);

	// Any filter change goes back to the first page.
	const filterWith = setter => value => {
		setter(value);
		setPage(1);
	};

	return (
		<>
			<Group align='flex-end' mb='md'>
				<MultiSelect
					label='Company'
					placeholder='All companies'
					data={companyOptions}
					value={companies}
					onChange={filterWith(setCompanies)}
					searchable
					clearable
					style={{ minWidth: 280, flex: 1 }}
				/>
				<TextInput
					label='Search'
					placeholder='Title or description'
					value={search}
					onChange={e => filterWith(setSearch)(e.currentTarget.value)}
				/>
			</Group>
			<Group mb='md'>
				<Checkbox
					label='Hide jobs outside my locations'
					checked={hideElsewhere}
					onChange={e => filterWith(setHideElsewhere)(e.currentTarget.checked)}
				/>
				<Checkbox
					label='Hide jobs already dealt with'
					checked={hideHandled}
					onChange={e => filterWith(setHideHandled)(e.currentTarget.checked)}
				/>
			</Group>
			<Text size='sm' color='dimmed' mb='xs'>
				Showing {filtered.length} of {jobs.length} jobs
			</Text>
			<ScrollArea>
				<Table striped highlightOnHover fontSize='sm'>
					<thead>
						<tr>
							<th>Fit</th>
							<th>Company</th>
							<th>Job</th>
							<th>Posted</th>
							<th>Status</th>
						</tr>
					</thead>
					<tbody>
						{pageRows.map(job => (
							<tr key={job.key}>
								<td>
									<Badge color={scoreColor(job.fit.score)}>{job.fit.score}</Badge>
								</td>
								<td>{job.company}</td>
								<td title={job.summary}>
									<JobLink job={job} />
									<FitDetails fit={job.fit} />
								</td>
								<td>{job.posted.replace(/T.*/, '').replace(/^Posted /, '')}</td>
								<td>
									<StatusSelect
										job={job}
										status={applications[job.key]?.status}
										onChange={onChange}
									/>
								</td>
							</tr>
						))}
					</tbody>
				</Table>
			</ScrollArea>
			{pageCount > 1 && (
				<Group position='center' mt='md'>
					<Pagination page={shownPage} onChange={setPage} total={pageCount} />
				</Group>
			)}
		</>
	);
}

function Applications({ applications, limits, onChange }) {
	const [showNotApplicable, setShowNotApplicable] = useState(false);
	const month = currentMonth();
	const records = Object.values(applications)
		.filter(a => showNotApplicable || a.status !== 'Not Applicable')
		.sort((a, b) => (b.appliedOn || '').localeCompare(a.appliedOn || ''));
	const overLimit = [...new Set(records.map(a => a.company))].filter(
		c => sentThisMonth(c, applications, month) > limitFor(c, limits)
	);

	return (
		<>
			{overLimit.length > 0 && (
				<Alert color='red' mb='md'>
					Over the monthly limit: {overLimit.join(', ')}
				</Alert>
			)}
			<Checkbox
				label='Show "Not Applicable"'
				checked={showNotApplicable}
				onChange={e => setShowNotApplicable(e.currentTarget.checked)}
				mb='md'
			/>
			{records.length === 0 ? (
				<Text color='dimmed'>
					Nothing tracked yet. Set a job's status to add it here.
				</Text>
			) : (
				<ScrollArea>
					<Table striped fontSize='sm'>
						<thead>
							<tr>
								<th>Applied</th>
								<th>Company</th>
								<th>Job</th>
								<th>Status</th>
								<th>Notes</th>
							</tr>
						</thead>
						<tbody>
							{records.map(a => (
								<tr key={a.key}>
									<td>
										{a.appliedOn && (
											<input
												type='date'
												aria-label={`Applied date for ${a.title}`}
												key={a.appliedOn}
												defaultValue={a.appliedOn}
												onBlur={e =>
													e.target.value &&
													e.target.value !== a.appliedOn &&
													onChange(a, { appliedOn: e.target.value })
												}
											/>
										)}
									</td>
									<td>{a.company}</td>
									<td>
										<JobLink job={a} />
									</td>
									<td>
										<StatusSelect job={a} status={a.status} onChange={onChange} />
									</td>
									<td>
										<TextInput
											size='xs'
											aria-label={`Notes for ${a.title}`}
											defaultValue={a.notes}
											onBlur={e =>
												e.target.value !== a.notes &&
												onChange(a, { notes: e.target.value })
											}
										/>
									</td>
								</tr>
							))}
						</tbody>
					</Table>
				</ScrollArea>
			)}
		</>
	);
}

export default function JobsPage() {
	const [files, setFiles] = useState([]);
	const [selectedFile, setSelectedFile] = useState(null);
	const [ranking, setRanking] = useState({ jobs: [], limits: {}, hasSkills: true });
	const [applications, setApplications] = useState({});
	const [error, setError] = useState('');
	const [loading, setLoading] = useState(false);

	useEffect(() => {
		Promise.all([fetchJson('/api/job-files'), fetchJson('/api/applications')])
			.then(([list, saved]) => {
				setFiles(list);
				setApplications(saved);
				// jobs.json accumulates closed jobs, so prefer the newest scrape.
				const latest = list.find(f => f.name.startsWith('scrape_')) || list[0];
				if (latest) setSelectedFile(latest.name);
			})
			.catch(e => setError(e.message));
	}, []);

	useEffect(() => {
		if (!selectedFile) return undefined;
		let current = true;
		setLoading(true);
		setError('');
		fetchJson(`/api/ranked-jobs/${encodeURIComponent(selectedFile)}`)
			.then(data => current && setRanking(data))
			.catch(e => {
				if (!current) return;
				setRanking({ jobs: [], limits: {}, hasSkills: true });
				setError(e.message);
			})
			.finally(() => current && setLoading(false));
		return () => {
			current = false;
		};
	}, [selectedFile]);

	const saveApplication = async (job, changes) => {
		const { key, company, title, url } = job;
		const { status, appliedOn, notes } = applications[key] || {};
		try {
			const saved = await fetchJson('/api/applications', {
				method: 'POST',
				headers: { 'Content-Type': 'application/json' },
				body: JSON.stringify({
					key, company, title, url, status, appliedOn, notes, ...changes,
				}),
			});
			setApplications(saved);
			setError('');
		} catch (e) {
			setError(`Not saved: ${e.message}`);
		}
	};

	const plan = useMemo(
		() => monthlyPlan(ranking.jobs, applications, ranking.limits, currentMonth()),
		[ranking, applications]
	);

	return (
		<Container size='xl' px='lg' my={40}>
			<Group position='apart' align='flex-end' mb='md'>
				<Title>Job search</Title>
				<Select
					label='Scrape file'
					data={files.map(f => f.name)}
					value={selectedFile}
					onChange={setSelectedFile}
					style={{ minWidth: 260 }}
				/>
			</Group>

			{error && (
				<Alert color='red' mb='md'>
					{error}
				</Alert>
			)}
			{!ranking.hasSkills && (
				<Alert color='yellow' mb='md' title='Your skills are not filled in yet'>
					Scores only reflect role and location, so many jobs tie. Set skill
					weights in job-profile.json, then reload this page.
				</Alert>
			)}
			{loading && <Text color='dimmed'>Loading…</Text>}

			<Tabs>
				<Tabs.Tab label='This month'>
					<MonthPlan
						plan={plan}
						applications={applications}
						onChange={saveApplication}
					/>
				</Tabs.Tab>
				<Tabs.Tab label='All jobs'>
					<AllJobs
						jobs={ranking.jobs}
						applications={applications}
						onChange={saveApplication}
					/>
				</Tabs.Tab>
				<Tabs.Tab label='Applications'>
					<Applications
						applications={applications}
						limits={ranking.limits}
						onChange={saveApplication}
					/>
				</Tabs.Tab>
			</Tabs>
		</Container>
	);
}

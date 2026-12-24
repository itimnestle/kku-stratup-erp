-- Tasks become numbered slips (TK-2569/0001) and the "done" stamp is signed.
alter table tasks add column if not exists doc_no text;
alter table tasks add column if not exists completed_by uuid references profiles(user_id) on delete set null;
alter table tasks add column if not exists completed_at timestamptz;

update tasks t set doc_no = next_doc_no('TK')
from (select id from tasks where doc_no is null order by created_at) o
where t.id = o.id;

alter table tasks alter column doc_no set default next_doc_no('TK');
alter table tasks alter column doc_no set not null;
create unique index if not exists tasks_doc_no_key on tasks (doc_no);

update tasks set completed_at = updated_at where status = 'done' and completed_at is null;

-- The club's real structure: six departments and a fixed list of core-team positions.
alter table profiles drop constraint if exists profiles_division_check;
alter table profiles drop constraint if exists profiles_position_check;
alter table tasks drop constraint if exists tasks_division_check;

-- Map the placeholder divisions onto the real departments.
update profiles set division = case division
  when 'Tech & Dev' then 'technology'
  when 'Design & Creative' then 'marketing'
  when 'Marketing & PR' then 'marketing'
  when 'Business & Pitch' then 'partnerships'
  when 'Operations' then 'coordination'
  else division end;
update tasks set division = case division
  when 'Tech & Dev' then 'technology'
  when 'Design & Creative' then 'marketing'
  when 'Marketing & PR' then 'marketing'
  when 'Business & Pitch' then 'partnerships'
  when 'Operations' then 'coordination'
  else division end;

-- Free-text positions cannot be mapped reliably; committee re-assigns them from the list.
update profiles set position = null
where position is not null and position not in (
    'club_advisor', 'senior_advisor', 'president', 'vice_president', 'executive_secretary', 'treasurer',
    'head_marketing', 'deputy_marketing', 'senior_marketing', 'associate_marketing', 'head_learning', 'deputy_learning',
    'senior_learning', 'associate_learning', 'head_technology', 'deputy_technology', 'senior_technology', 'associate_technology',
    'head_partnerships', 'deputy_partnerships', 'senior_partnerships', 'associate_partnerships', 'head_people', 'deputy_people',
    'senior_people', 'associate_people', 'head_coordination', 'deputy_coordination', 'senior_coordination', 'associate_coordination');

alter table profiles add constraint profiles_division_check check (division in ('marketing', 'learning', 'technology', 'partnerships', 'people', 'coordination'));
alter table tasks add constraint tasks_division_check check (division in ('marketing', 'learning', 'technology', 'partnerships', 'people', 'coordination'));
alter table profiles add constraint profiles_position_check check (position in (
    'club_advisor', 'senior_advisor', 'president', 'vice_president', 'executive_secretary', 'treasurer',
    'head_marketing', 'deputy_marketing', 'senior_marketing', 'associate_marketing', 'head_learning', 'deputy_learning',
    'senior_learning', 'associate_learning', 'head_technology', 'deputy_technology', 'senior_technology', 'associate_technology',
    'head_partnerships', 'deputy_partnerships', 'senior_partnerships', 'associate_partnerships', 'head_people', 'deputy_people',
    'senior_people', 'associate_people', 'head_coordination', 'deputy_coordination', 'senior_coordination', 'associate_coordination'));

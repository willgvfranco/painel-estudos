-- Server-side limits that mirror src/domain/validate.ts.
-- Without them, a client that bypasses the app could store a row every device then rejects on pull
-- ("Server sent invalid data"), which blocks sync for the whole account.
-- NOT VALID: existing rows are not rechecked (nothing breaks on apply); every new write is.
begin;

alter table public.subjects add constraint subjects_sort_check2 check (sort >= 0) not valid;
alter table public.exams add constraint exams_board_check2 check (length(board) <= 60) not valid;
alter table public.exam_subjects add constraint exam_subjects_weight_check2 check (weight <= 1000) not valid;
alter table public.tag_groups add constraint tag_groups_sort_check2 check (sort >= 0) not valid;
alter table public.study_sessions add constraint study_sessions_limits_check2
  check (duration_ms <= 1000000000000 and questions <= 1000000 and correct <= 1000000) not valid;
alter table public.mock_exams add constraint mock_exams_limits_check2
  check (length(board) <= 60 and duration_min <= 10000) not valid;
alter table public.mock_exam_results add constraint mock_exam_results_limits_check2
  check (questions <= 1000000 and correct <= 1000000) not valid;
alter table public.active_timer add constraint active_timer_limits_check2 check (accumulated_ms <= 1000000000000) not valid;
alter table public.settings add constraint settings_limits_check2
  check (daily_goal_min between 0 and 1440 and pomodoro_min between 0 and 240 and retention between 0.7 and 0.99) not valid;

commit;

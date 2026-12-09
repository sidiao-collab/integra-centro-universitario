-- 0009 — Novo cargo: Direção de Operações (dir_op), com perfil de validador e escopo em todos os cursos.
-- Idempotente (não altera o cargo se ele já existir). A conta da pessoa é criada pelo convite ou cadastro e designada em Administração.
insert into public.registros (projeto, col, id, dados)
select 'integra-cu', 'perfis', 'dir_op', jsonb_build_object('id', 'dir_op', 'cargo', 'Direção de Operações', 'nome', '', 'portaria', '', 'papel', 'validador', 'cursos', jsonb_build_array('*'), 'ativo', true)
where exists (select 1 from public.projetos where id = 'integra-cu')
on conflict (projeto, col, id) do nothing;

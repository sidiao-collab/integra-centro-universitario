-- Designação do PRIMEIRO administrador. Execute UMA vez no SQL Editor do Supabase
-- (o editor roda com privilégio de proprietário; nenhuma chave secreta vai para o front-end).
-- Antes: Authentication › Users › "Invite user" com o e-mail institucional do administrador.

insert into public.projetos (id, nome) values ('integra-cu', 'Faculdade Integra | Preparação para Centro Universitário')
on conflict (id) do nothing;

insert into public.membros (projeto, user_id, perfil_id, papel, cursos)
select 'integra-cu', u.id, 'admin_inst', 'admin', array['*']
from auth.users u
where lower(u.email) = lower('TROQUE-PELO-EMAIL-DO-ADMINISTRADOR@faculdadeintegra.edu.br')
on conflict (projeto, user_id) do update set papel = 'admin', perfil_id = 'admin_inst', ativo = true;

-- Confira: deve retornar exatamente uma linha.
select m.perfil_id, m.papel, u.email from public.membros m join auth.users u on u.id = m.user_id where m.projeto = 'integra-cu';

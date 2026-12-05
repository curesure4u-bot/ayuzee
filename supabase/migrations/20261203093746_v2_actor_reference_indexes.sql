-- These nullable actor references have no existing index with the same leading column.
create index doctor_reviews_moderator_idx on public.doctor_reviews (moderated_by);
create index medical_documents_uploader_idx on public.medical_documents (uploaded_by);

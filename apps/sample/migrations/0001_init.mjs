export default {
  statements: [
    {
      sql: 'create table "feedbacks" ("feedback_id" text not null primary key, "title" text not null, "votes" integer not null)',
      parameters: [],
    },
    {
      sql: 'insert into "feedbacks" ("feedback_id", "title", "votes") values (def9_nanoid(?), ?, ?), (def9_nanoid(?), ?, ?)',
      parameters: ["fbi", "Dark mode", 2, "fbi", "CSV export", 1],
    },
  ],
}

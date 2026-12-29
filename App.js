import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';

import LibraryScreen from './LibraryScreen';

// Ця функція запускається один раз перед показом головного екрана.
// Вона створює базу, таблиці та початкові жанри.
async function initDatabase(db) {
  await db.execAsync(
    'PRAGMA journal_mode = WAL; ' +
      'PRAGMA foreign_keys = ON; ' +
      'CREATE TABLE IF NOT EXISTS genres (' +
      'id INTEGER PRIMARY KEY AUTOINCREMENT, ' +
      'name TEXT NOT NULL UNIQUE); ' +
      'CREATE TABLE IF NOT EXISTS books (' +
      'id INTEGER PRIMARY KEY AUTOINCREMENT, ' +
      'title TEXT NOT NULL, ' +
      'author TEXT NOT NULL, ' +
      'is_read INTEGER NOT NULL DEFAULT 0, ' +
      'genre_id INTEGER NOT NULL, ' +
      'FOREIGN KEY (genre_id) REFERENCES genres(id) ON DELETE CASCADE); ' +
      "INSERT OR IGNORE INTO genres (name) VALUES ('Фантастика'); " +
      "INSERT OR IGNORE INTO genres (name) VALUES ('Детектив'); " +
      "INSERT OR IGNORE INTO genres (name) VALUES ('Психологія'); " +
      "INSERT OR IGNORE INTO genres (name) VALUES ('Програмування');"
  );
}

export default function App() {
  return (
    <SQLiteProvider databaseName="library.db" onInit={initDatabase}>
      <StatusBar style="dark" />
      <LibraryScreen />
    </SQLiteProvider>
  );
}

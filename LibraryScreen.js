import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useSQLiteContext } from 'expo-sqlite';

function GenreChip({ label, selected, onPress }) {
  return (
    <Pressable
      onPress={onPress}
      style={[styles.chip, selected && styles.chipSelected]}
    >
      <Text style={[styles.chipText, selected && styles.chipTextSelected]}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function LibraryScreen() {
  const db = useSQLiteContext();

  const [genres, setGenres] = useState([]);
  const [books, setBooks] = useState([]);
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [selectedGenreId, setSelectedGenreId] = useState(null);
  const [filterGenreId, setFilterGenreId] = useState(null);
  const [newGenre, setNewGenre] = useState('');
  const [statistics, setStatistics] = useState({ read: 0, total: 0 });

  // Одна функція перечитує дані після кожної зміни в базі.
  async function loadData(activeFilter = filterGenreId) {
    const genreRows = await db.getAllAsync(
      'SELECT id, name FROM genres ORDER BY name ASC'
    );

    let bookRows;
    if (activeFilter === null) {
      bookRows = await db.getAllAsync(
        'SELECT books.id, books.title, books.author, books.is_read, ' +
          'books.genre_id, genres.name AS genre_name ' +
          'FROM books ' +
          'INNER JOIN genres ON genres.id = books.genre_id ' +
          'ORDER BY books.id DESC'
      );
    } else {
      bookRows = await db.getAllAsync(
        'SELECT books.id, books.title, books.author, books.is_read, ' +
          'books.genre_id, genres.name AS genre_name ' +
          'FROM books ' +
          'INNER JOIN genres ON genres.id = books.genre_id ' +
          'WHERE books.genre_id = ? ' +
          'ORDER BY books.id DESC',
        [activeFilter]
      );
    }

    const progress = await db.getFirstAsync(
      'SELECT COUNT(*) AS total, COALESCE(SUM(is_read), 0) AS read FROM books'
    );

    setGenres(genreRows);
    setBooks(bookRows);
    setStatistics({
      read: Number(progress?.read ?? 0),
      total: Number(progress?.total ?? 0),
    });

    // При першому запуску автоматично обираємо перший жанр у формі.
    if (selectedGenreId === null && genreRows.length > 0) {
      setSelectedGenreId(genreRows[0].id);
    }
  }

  useEffect(() => {
    // Початкове читання з SQLite навмисно заповнює стан екрана.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadData(null).catch(showDatabaseError);
    // База з SQLiteProvider стабільна, тому завантажуємо лише при монтуванні.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function showDatabaseError(error) {
    console.error(error);
    Alert.alert('Помилка', 'Не вдалося виконати операцію з базою даних.');
  }

  async function addBook() {
    if (!title.trim() || !author.trim() || selectedGenreId === null) {
      Alert.alert('Заповніть форму', 'Вкажіть назву, автора та жанр книги.');
      return;
    }

    try {
      // Значення передаємо через ?, а не вставляємо прямо в SQL-рядок.
      await db.runAsync(
        'INSERT INTO books (title, author, genre_id) VALUES (?, ?, ?)',
        [title.trim(), author.trim(), selectedGenreId]
      );

      setTitle('');
      setAuthor('');
      await loadData();
    } catch (error) {
      showDatabaseError(error);
    }
  }

  async function toggleRead(book) {
    try {
      const nextStatus = book.is_read === 1 ? 0 : 1;
      await db.runAsync('UPDATE books SET is_read = ? WHERE id = ?', [
        nextStatus,
        book.id,
      ]);
      await loadData();
    } catch (error) {
      showDatabaseError(error);
    }
  }

  function askToDelete(book) {
    Alert.alert('Видалити книгу?', '«' + book.title + '» буде видалено.', [
      { text: 'Скасувати', style: 'cancel' },
      {
        text: 'Видалити',
        style: 'destructive',
        onPress: () => deleteBook(book.id),
      },
    ]);
  }

  async function deleteBook(id) {
    try {
      await db.runAsync('DELETE FROM books WHERE id = ?', [id]);
      await loadData();
    } catch (error) {
      showDatabaseError(error);
    }
  }

  async function addGenre() {
    const name = newGenre.trim();
    if (!name) {
      Alert.alert('Введіть жанр', 'Напишіть назву нового жанру.');
      return;
    }

    try {
      const result = await db.runAsync(
        'INSERT OR IGNORE INTO genres (name) VALUES (?)',
        [name]
      );

      if (result.changes === 0) {
        Alert.alert('Такий жанр уже є');
        return;
      }

      setNewGenre('');
      setSelectedGenreId(result.lastInsertRowId);
      await loadData();
    } catch (error) {
      showDatabaseError(error);
    }
  }

  async function chooseFilter(id) {
    setFilterGenreId(id);
    try {
      await loadData(id);
    } catch (error) {
      showDatabaseError(error);
    }
  }

  function renderBook({ item }) {
    const isRead = item.is_read === 1;

    return (
      <View style={styles.bookCard}>
        <View style={styles.bookTopRow}>
          <View style={styles.bookInfo}>
            <Text style={styles.bookTitle}>{item.title}</Text>
            <Text style={styles.bookAuthor}>Автор: {item.author}</Text>
          </View>
          <Text style={[styles.status, isRead && styles.statusRead]}>
            {isRead ? 'Прочитано' : 'У планах'}
          </Text>
        </View>

        <Text style={styles.genreLabel}>{item.genre_name}</Text>

        <View style={styles.cardActions}>
          <Pressable style={styles.statusButton} onPress={() => toggleRead(item)}>
            <Text style={styles.statusButtonText}>
              {isRead ? 'Повернути у плани' : 'Позначити прочитаною'}
            </Text>
          </Pressable>
          <Pressable style={styles.deleteButton} onPress={() => askToDelete(item)}>
            <Text style={styles.deleteButtonText}>Видалити</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const progressWidth =
    statistics.total === 0
      ? '0%'
      : String(Math.round((statistics.read / statistics.total) * 100)) + '%';

  const listHeader = (
    <View>
      <View style={styles.hero}>
        <Text style={styles.eyebrow}>МОЯ КОЛЕКЦІЯ</Text>
        <Text style={styles.heading}>Особиста бібліотека</Text>
        <Text style={styles.progressText}>
          Прочитано: {statistics.read} з {statistics.total} книг
        </Text>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: progressWidth }]} />
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Додати книгу</Text>
        <TextInput
          style={styles.input}
          placeholder="Назва книги"
          placeholderTextColor="#94a3b8"
          value={title}
          onChangeText={setTitle}
        />
        <TextInput
          style={styles.input}
          placeholder="Автор"
          placeholderTextColor="#94a3b8"
          value={author}
          onChangeText={setAuthor}
        />

        <Text style={styles.inputLabel}>Оберіть жанр:</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chipRow}
          keyboardShouldPersistTaps="handled"
        >
          {genres.map((genre) => (
            <GenreChip
              key={genre.id}
              label={genre.name}
              selected={selectedGenreId === genre.id}
              onPress={() => setSelectedGenreId(genre.id)}
            />
          ))}
        </ScrollView>

        <Pressable style={styles.primaryButton} onPress={addBook}>
          <Text style={styles.primaryButtonText}>Додати книгу</Text>
        </Pressable>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Новий жанр</Text>
        <View style={styles.inlineForm}>
          <TextInput
            style={[styles.input, styles.inlineInput]}
            placeholder="Наприклад, Історія"
            placeholderTextColor="#94a3b8"
            value={newGenre}
            onChangeText={setNewGenre}
          />
          <Pressable style={styles.smallButton} onPress={addGenre}>
            <Text style={styles.smallButtonText}>+ Жанр</Text>
          </Pressable>
        </View>
      </View>

      <Text style={styles.sectionTitleOutside}>Мої книги</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterRow}
      >
        <GenreChip
          label="Усі"
          selected={filterGenreId === null}
          onPress={() => chooseFilter(null)}
        />
        {genres.map((genre) => (
          <GenreChip
            key={genre.id}
            label={genre.name}
            selected={filterGenreId === genre.id}
            onPress={() => chooseFilter(genre.id)}
          />
        ))}
      </ScrollView>
    </View>
  );

  return (
    <View style={styles.page}>
      <KeyboardAvoidingView
        style={styles.screen}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <FlatList
          data={books}
          keyExtractor={(item) => String(item.id)}
          renderItem={renderBook}
          ListHeaderComponent={listHeader}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyTitle}>Книг поки немає</Text>
              <Text style={styles.emptyText}>
                Додайте першу книгу або оберіть інший жанр у фільтрі.
              </Text>
            </View>
          }
          contentContainerStyle={styles.listContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        />
      </KeyboardAvoidingView>
    </View>
  );
}

const colors = {
  background: '#f5f3ff',
  card: '#ffffff',
  primary: '#6d28d9',
  primaryDark: '#4c1d95',
  primaryLight: '#ede9fe',
  text: '#1e1b4b',
  muted: '#64748b',
  border: '#ddd6fe',
  success: '#15803d',
  successLight: '#dcfce7',
  danger: '#dc2626',
};

const styles = StyleSheet.create({
  page: {
    flex: 1,
    width: '100%',
    alignItems: 'center',
    backgroundColor: Platform.OS === 'web' ? '#eef2ff' : colors.background,
  },
  screen: {
    flex: 1,
    width: '100%',
    maxWidth: Platform.OS === 'web' ? 430 : undefined,
    alignSelf: 'center',
    backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? 34 : 54,
    borderLeftWidth: Platform.OS === 'web' ? 1 : 0,
    borderRightWidth: Platform.OS === 'web' ? 1 : 0,
    borderColor: colors.border,
  },
  listContent: {
    paddingHorizontal: 18,
    paddingBottom: 40,
  },
  hero: {
    paddingTop: 12,
    paddingBottom: 20,
  },
  eyebrow: {
    color: colors.primary,
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  heading: {
    color: colors.text,
    fontSize: 28,
    fontWeight: '800',
    marginTop: 4,
  },
  progressText: {
    color: colors.primaryDark,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 12,
  },
  progressTrack: {
    height: 8,
    backgroundColor: '#ddd6fe',
    borderRadius: 999,
    marginTop: 8,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: colors.primary,
    borderRadius: 999,
  },
  section: {
    backgroundColor: colors.card,
    borderColor: colors.border,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 16,
    shadowColor: '#4c1d95',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionTitle: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    marginBottom: 12,
  },
  sectionTitleOutside: {
    color: colors.text,
    fontSize: 20,
    fontWeight: '800',
    marginTop: 2,
    marginBottom: 10,
  },
  input: {
    minHeight: 48,
    backgroundColor: '#fafafa',
    borderColor: '#d8d5e5',
    borderWidth: 1,
    borderRadius: 12,
    color: colors.text,
    fontSize: 15,
    paddingHorizontal: 14,
    marginBottom: 10,
  },
  inputLabel: {
    color: colors.muted,
    fontSize: 13,
    fontWeight: '700',
    marginTop: 2,
    marginBottom: 8,
  },
  chipRow: {
    paddingBottom: 4,
  },
  filterRow: {
    paddingBottom: 14,
  },
  chip: {
    backgroundColor: '#e2e8f0',
    borderRadius: 999,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginRight: 8,
  },
  chipSelected: {
    backgroundColor: colors.primary,
  },
  chipText: {
    color: '#334155',
    fontSize: 14,
    fontWeight: '700',
  },
  chipTextSelected: {
    color: '#ffffff',
  },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: 12,
    alignItems: 'center',
    paddingVertical: 13,
    marginTop: 12,
  },
  primaryButtonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '800',
  },
  inlineForm: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  inlineInput: {
    flex: 1,
    marginBottom: 0,
    marginRight: 10,
  },
  smallButton: {
    minHeight: 48,
    backgroundColor: colors.primaryDark,
    borderRadius: 12,
    justifyContent: 'center',
    paddingHorizontal: 15,
  },
  smallButtonText: {
    color: '#ffffff',
    fontWeight: '800',
  },
  bookCard: {
    backgroundColor: colors.card,
    borderColor: '#e2e8f0',
    borderWidth: 1,
    borderRadius: 16,
    padding: 15,
    marginBottom: 12,
  },
  bookTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  bookInfo: {
    flex: 1,
    paddingRight: 10,
  },
  bookTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  bookAuthor: {
    color: colors.muted,
    fontSize: 14,
    marginTop: 4,
  },
  genreLabel: {
    alignSelf: 'flex-start',
    color: colors.primaryDark,
    backgroundColor: colors.primaryLight,
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '700',
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginTop: 12,
  },
  status: {
    color: '#92400e',
    backgroundColor: '#fef3c7',
    borderRadius: 8,
    fontSize: 12,
    fontWeight: '800',
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  statusRead: {
    color: colors.success,
    backgroundColor: colors.successLight,
  },
  cardActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopColor: '#f1f5f9',
    borderTopWidth: 1,
    marginTop: 14,
    paddingTop: 12,
  },
  statusButton: {
    flex: 1,
    backgroundColor: colors.primaryLight,
    borderRadius: 10,
    alignItems: 'center',
    paddingVertical: 10,
    marginRight: 10,
  },
  statusButtonText: {
    color: colors.primaryDark,
    fontSize: 13,
    fontWeight: '800',
  },
  deleteButton: {
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  deleteButtonText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '800',
  },
  emptyState: {
    backgroundColor: 'rgba(255, 255, 255, 0.72)',
    borderColor: colors.border,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderRadius: 16,
    alignItems: 'center',
    padding: 24,
  },
  emptyTitle: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '800',
  },
  emptyText: {
    color: colors.muted,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
  },
});

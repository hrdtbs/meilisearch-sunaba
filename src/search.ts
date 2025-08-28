import { MeiliSearch } from 'meilisearch';

// --- 設定 ---
const MEILI_HOST = 'http://127.0.0.1:7700';
const MEILI_INDEX_NAME = 'local-images'; // indexer.tsと名前を合わせます

// コマンドラインから検索クエリを取得
const query = process.argv[2];

if (!query) {
  console.error('Error: Please provide a search query.');
  console.log('Usage: npm run search -- "your search query"');
  process.exit(1);
}

const runSearch = async (searchQuery: string) => {
  console.log(`🔍 Searching for: "${searchQuery}"\n`);
  try {
    const client = new MeiliSearch({ host: MEILI_HOST });
    const index = client.index(MEILI_INDEX_NAME);
    
    const searchResults = await index.search(searchQuery, { limit: 5 });

    if (searchResults.hits.length === 0) {
      console.log('No results found.');
      return;
    }

    console.log(`Found ${searchResults.estimatedTotalHits} results. Showing top ${searchResults.hits.length}:\n`);
    
    searchResults.hits.forEach((hit, i) => {
      console.log(`--- Result ${i + 1} ---`);
      console.log(`  📂 File: ${hit.fileName}`);
      console.log(`  📄 Path: ${hit.filePath}`);
      console.log(`  💬 Description: ${hit.description}`);
      console.log(`  🏷️ Tags: ${(hit.tags as string[]).join(', ')}`);
      console.log(`  🎨 Colors: ${(hit.colors as string[]).join(', ')}\n`);
    });
  } catch (error) {
    console.error('Error during search:', error);
  }
};

runSearch(query);
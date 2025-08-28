import { MeiliSearch } from 'meilisearch';
import { GoogleGenAI, Type } from '@google/genai';
import { promises as fs } from 'node:fs';
import path from 'node:path';

interface GeminiResponse {
  description: string;
  tags: string[];
  colors: string[];
}

interface ImageDocument extends GeminiResponse {
  id: string;
  fileName: string;
  filePath: string;
  createdAt: Date;
}

const IMAGE_DIR = './images';
const MEILI_HOST = 'http://127.0.0.1:7700';
const MEILI_INDEX_NAME = 'local-images';

const GEMINI_API_KEY = process.env.GEMINI_API_KEY;
if (!GEMINI_API_KEY) {
  throw new Error('GEMINI_API_KEY is not defined in .env file');
}

const meiliClient = new MeiliSearch({ host: MEILI_HOST });
const genAI = new GoogleGenAI({
    apiKey: GEMINI_API_KEY
});

const fileToGenerativePart = async (filePath: string) => {
  const data = await fs.readFile(filePath);
  return {
    inlineData: {
      data: data.toString('base64'),
      mimeType: `image/${path.extname(filePath).slice(1)}`,
    },
  };
};

const getImagePaths = async (dir: string): Promise<string[]> => {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map(async (entry) => {
      const res = path.resolve(dir, entry.name);
      if (entry.isDirectory()) {
        return getImagePaths(res);
      }
      if (/\.(jpg|jpeg|png|gif|webp)$/i.test(res)) {
        return res;
      }
      return [];
    })
  );
  return files.flat();
};

const generateImageData = async (filePath: string): Promise<GeminiResponse | null> => {
  try {
    const prompt = `
        You are a specialized system for extracting structured data from images.
        Analyze the provided image.
        Accurately fill in the fields defined by the schema. Pay close attention to detail and ensure the highest possible accuracy.
    `;
    const imagePart = await fileToGenerativePart(filePath);
    const response = await genAI.models.generateContent({
        model: "gemini-2.5-flash",
        contents: [imagePart, prompt],
        config:{
            temperature: 0.1,
            responseMimeType: 'application/json',
            responseSchema: {
                type: Type.OBJECT,
                properties: {
                    description: { 
                        type: Type.STRING,
                        description: 'A concise Japanese sentence describing the image\'s content'
                    },
                    tags: { 
                        type: Type.ARRAY, 
                        items: { type: Type.STRING },
                        description: 'An array of up to 10 Japanese keywords related to the image'
                    },
                    colors: { 
                        type: Type.ARRAY, 
                        items: { type: Type.STRING },
                        description: 'Up to 3 main colors of the image, in Japanese names.'
                    },
                },
            }
        }
    })
    return JSON.parse(response.text!) as GeminiResponse;
  } catch (error) {
    console.error(`Error processing ${filePath} with Gemini:`, error);
    return null;
  }
};

// https://www.meilisearch.com/docs/learn/getting_started/indexes#index-uid
const generateId = (seed: string) => {
   const regex = /[^a-zA-Z0-9]/g;
  return seed.replace(regex, '-');
};


const index = meiliClient.index(MEILI_INDEX_NAME);

const runIndexer = async () => {
  console.log('Indexing process started...');
  const imagePaths = await getImagePaths(IMAGE_DIR);
  console.log(`Found ${imagePaths.length} images.`);

  const existingDocs = await index.getDocuments({ limit: 100000, fields: ['id'] }); 
  const existingIds = new Set(existingDocs.results.map(doc => doc.id));

  const documents: ImageDocument[] = [];
  for (const filePath of imagePaths) {
    console.log(`Processing: ${filePath}`);
    const id = generateId(path.resolve(filePath));
    if (existingIds.has(id)) {
      console.log(`Document with ID ${id} already exists. Skipping...`);
      continue;
    }
    const [fileStats, geminiData] = await Promise.all([
      fs.stat(filePath),
      generateImageData(filePath),
    ]);

    if (geminiData) {
      documents.push({
        id: generateId(path.resolve(filePath)),
        fileName: path.basename(filePath),
        filePath: path.resolve(filePath),
        createdAt: fileStats.birthtime,
        ...geminiData,
      });
    }
  }

  if (documents.length > 0) {
    console.log(`\nAdding ${documents.length} documents to Meilisearch...`);
   

    const task = await index.addDocuments(documents);
    console.log(`Task submitted. Waiting for completion...`);
    await meiliClient.tasks.waitForTask(task.taskUid);
    console.log('✅ Documents added successfully.');

    console.log('Updating index settings...');

    await index.updateSettings({
      searchableAttributes: ["*"],
      filterableAttributes: ['tags', 'colors', 'quality'],
      sortableAttributes: ['createdAt'],
    });
    console.log('✅ Index settings updated.');
  }

  console.log('✨ Indexing process finished!');
};

runIndexer().catch(console.error);
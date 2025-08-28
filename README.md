# meilisearch-sunaba

[Meilisearch](https://www.meilisearch.com/docs/home)（メイリサーチ）で遊ぶためのリポジトリ

## 遊び方

- imagesディレクトリに画像を入れる
- Meilisearchを起動する
  ```shell
  docker-compose up
  ```
- Gemini API Keyを設定する
  - `.env`ファイルを作成し、以下のように記述する
    ```
    GEMINI_API_KEY=your_gemini_api_key_here
    ```
- Indexを貼る
  - 依存関係のインストール
    ```shell
    pnpm install
    ```
  - インデックスを貼る
    ```shell
    pnpm run index
    ```
- 確認する
  - http://127.0.0.1:7700/ を開く
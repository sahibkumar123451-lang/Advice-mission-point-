import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { strToU8, zipSync } from 'fflate';
import { processAssistantQuery } from './aiAssistantSemantic';
import {
  buildKnowledgeItem,
  deduplicateKnowledgeItems,
  deduplicateKnowledgeItemsAsync,
  extractDocxTextFromBuffer,
  extractSearchTokensForCloud,
  getKnowledgeIndexStats,
  parseDirectBulkText,
  parseDirectBulkTextAsync,
  parseSmartTextDataset,
  searchAiKnowledgeBase,
  searchAiKnowledgeBaseMulti,
  type CloudAiKnowledgeItem,
} from './aiKnowledgeStore';
import { buildSafeLearningCandidate } from './aiLearningQueue';
import {
  createResumableImportCheckpoint,
  runResumableAiKnowledgeImport,
  type ResumableImportCheckpoint,
} from './aiKnowledgeImportJob';
import { DEFAULT_SITE_DATA } from './seedData';

describe('Custom Chatbot AI Training & Pure-JS Search Production Upgrade', () => {
  it('parses multi-line & numbered प्रश्न/उत्तर pairs plus 2,500 stacked entries rapidly', () => {
    const sample = `प्रश्न: भारत के प्रधानमंत्री कौन हैं?
उत्तर: नरेंद्र मोदी।

1. प्रश्न: भारत की राजधानी क्या है?
उत्तर: नई दिल्ली।

प्रश्न: कोचिंग की मुख्य विशेषताएँ क्या हैं?
उत्तर: यहाँ कक्षा 6 से 12 तक की पढ़ाई होती है।
प्रतिदिन अभ्यास प्रश्न भी दिए जाते हैं।`;

    const parsed = parseDirectBulkText(sample, 'test_bulk.txt', 'General Knowledge');
    assert.equal(parsed.length, 3);
    assert.equal(parsed[0].questionText, 'भारत के प्रधानमंत्री कौन हैं?');
    assert.equal(parsed[0].answerText, 'नरेंद्र मोदी।');
    assert.equal(parsed[1].questionText, 'भारत की राजधानी क्या है?');
    assert.equal(parsed[1].answerText, 'नई दिल्ली।');
    assert.ok(parsed[2].answerText.includes('प्रतिदिन अभ्यास प्रश्न'));

    // Scale test: 2,500 stacked Q&As
    const lines: string[] = [];
    for (let i = 1; i <= 2500; i += 1) {
      lines.push(`प्रश्न: सामान्य ज्ञान प्रश्न संख्या ${i} क्या है?\nउत्तर: इसका सटीक उत्तर क्रमांक ${i} है।`);
    }
    const massiveText = lines.join('\n\n');
    const started = Date.now();
    const massiveParsed = parseDirectBulkText(massiveText, 'massive_2500.txt', 'General Knowledge');
    const elapsedMs = Date.now() - started;

    assert.equal(massiveParsed.length, 2500);
    assert.ok(elapsedMs < 3000, `Expected <3s parse for 2,500 pairs, took ${elapsedMs}ms`);
    assert.ok(Array.isArray(massiveParsed[0].searchTokens) && massiveParsed[0].searchTokens.length > 0);
  });

  it('extracts structured Q&A content cleanly from real ZIP-compressed DOCX files', () => {
    const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  <w:body>
    <w:p><w:r><w:t>प्रश्न: बिहार की राजधानी क्या है?</w:t></w:r></w:p>
    <w:p><w:r><w:t>उत्तर: पटना।</w:t></w:r></w:p>
    <w:p><w:r><w:t>प्रश्न: दरभंगा किस राज्य में है?</w:t></w:r></w:p>
    <w:p><w:r><w:t>उत्तर: बिहार राज्य में है।</w:t></w:r></w:p>
  </w:body>
</w:document>`;

    const zipBytes = zipSync({
      'word/document.xml': strToU8(xml),
    });

    const extractedText = extractDocxTextFromBuffer(zipBytes);
    assert.ok(extractedText.includes('बिहार की राजधानी क्या है?'));
    assert.ok(extractedText.includes('पटना।'));

    const items = parseSmartTextDataset(extractedText, 'gk_notes.docx', 'General Knowledge');
    assert.equal(items.length, 2);
    assert.equal(items[0].answerText, 'पटना।');
    assert.equal(items[1].answerText, 'बिहार राज्य में है।');

    const eqTxt = `What is your favourite colour = Red\nभारत की राजधानी क्या है? = नई दिल्ली`;
    const eqItems = parseSmartTextDataset(eqTxt, 'qa_pairs.txt', 'General Knowledge');
    assert.equal(eqItems.length, 2);
    assert.equal(eqItems[0].questionText, 'What is your favourite colour');
    assert.equal(eqItems[0].answerText, 'Red');
  });

  it('understands paraphrased, abbreviated, reverse-entity, typo & multi-record questions via BM25 + TF-IDF', async () => {
    const kb: CloudAiKnowledgeItem[] = [
      buildKnowledgeItem({
        questionText: 'भारत के प्रधानमंत्री कौन हैं?',
        answerText: 'नरेंद्र मोदी।',
        category: 'General Knowledge',
      }),
      buildKnowledgeItem({
        questionText: 'भारत की राजधानी क्या है?',
        answerText: 'नई दिल्ली।',
        category: 'General Knowledge',
      }),
      buildKnowledgeItem({
        questionText: 'बिहार की राजधानी क्या है?',
        answerText: 'बिहार की राजधानी पटना है। यह गंगा नदी के किनारे बसा ऐतिहासिक शहर है।',
        category: 'General Knowledge',
      }),
      buildKnowledgeItem({
        questionText: 'बिहार के मुख्य ऐतिहासिक शहर पटना की विशेषता क्या है?',
        answerText: 'पटना प्राचीन काल में पाटलिपुत्र के नाम से प्रसिद्ध था और अब बिहार का प्रमुख शैक्षणिक केंद्र है।',
        category: 'General Knowledge',
      }),
    ];

    const paraphraseQueries = [
      'भारत के PM कौन हैं?',
      'हमारे देश के प्रधानमंत्री का नाम बताओ',
      'अभी भारत का प्रधानमंत्री कौन है?',
      'Who is prime minister of india?',
    ];

    for (const q of paraphraseQueries) {
      const hit = searchAiKnowledgeBase(q, kb);
      assert.ok(hit && hit.item.answerText.includes('नरेंद्र मोदी'), `Failed paraphrase: ${q}`);

      const res = await processAssistantQuery(q, {
        siteData: DEFAULT_SITE_DATA,
        knowledgeBase: kb,
      });
      assert.ok(res.text.includes('नरेंद्र मोदी'), `Chat answer missed PM for: ${q}, got ${res.text}`);
    }

    // Reverse entity lookup: asking about the entity in the answer
    const reverseHit = searchAiKnowledgeBaseMulti('नरेंद्र मोदी कौन हैं?', kb, { limit: 2, minScore: 18 });
    assert.ok(reverseHit.length > 0 && reverseHit[0].item.answerText.includes('नरेंद्र मोदी'));
    const reverseRes = await processAssistantQuery('नरेंद्र मोदी कौन हैं?', {
      siteData: DEFAULT_SITE_DATA,
      knowledgeBase: kb,
    });
    assert.ok(reverseRes.text.includes('नरेंद्र मोदी') && reverseRes.text.includes('प्रधानमंत्री'));

    // Multi-record synthesis on closely related topic
    const multiRes = await processAssistantQuery('बिहार राजधानी पटना विशेषता बताइए', {
      siteData: DEFAULT_SITE_DATA,
      knowledgeBase: kb,
    });
    assert.ok(multiRes.text.includes('गंगा नदी'));
    assert.ok((multiRes.matchedRecordsCount || 0) >= 1);

    // Conversation context follow-up ("उनकी राजधानी?" after discussing भारत)
    const contextRes = await processAssistantQuery('उसकी राजधानी क्या है?', {
      siteData: DEFAULT_SITE_DATA,
      knowledgeBase: kb,
      context: {
        responseLanguage: 'hi',
        recentTurns: [
          { role: 'user', text: 'भारत के प्रधानमंत्री कौन हैं?' },
          { role: 'assistant', text: 'नरेंद्र मोदी।' },
        ],
      },
    });
    assert.ok(contextRes.text.includes('नई दिल्ली'), `Expected context capital reply, got: ${contextRes.text}`);

    // Strictly never fabricates unknown private details
    const unknown = await processAssistantQuery('ज़ोर्गॉन ग्रह पर स्थित नीले संग्रहालय के गुप्त ताले का कोड क्या है?', {
      siteData: DEFAULT_SITE_DATA,
      knowledgeBase: kb,
    });
    assert.equal(unknown.kind, 'unknown');
  });

  it('retrieves accurately across 3,000+ indexed records in milliseconds', () => {
    const bulk: CloudAiKnowledgeItem[] = [];
    for (let i = 1; i <= 3000; i += 1) {
      bulk.push(
        buildKnowledgeItem({
          id: `bulk_${i}`,
          questionText: `रासायनिक तत्व क्रमांक ${i} का विशेष गुण क्या है?`,
          answerText: `तत्व क्रमांक ${i} का रासायनिक गुण कोड EL-${i} है।`,
          category: 'Subjects',
        }),
      );
    }
    bulk.push(
      buildKnowledgeItem({
        id: 'target_special',
        questionText: 'प्रकाश संश्लेषण किस प्रक्रिया को कहते हैं?',
        answerText: 'पौधे सूर्य के प्रकाश की उपस्थिति में अपना भोजन बनाते हैं, इसे प्रकाश संश्लेषण कहते हैं।',
        category: 'Subjects',
      }),
    );

    const stats = getKnowledgeIndexStats(bulk);
    assert.equal(stats.docCount, 3001);
    assert.ok(stats.vocabSize > 100);

    const start = Date.now();
    const hit = searchAiKnowledgeBase('पौधे सूर्य के प्रकाश से भोजन कैसे बनाते हैं?', bulk);
    const searchMs = Date.now() - start;

    assert.ok(hit && hit.item.id === 'target_special');
    assert.ok(searchMs < 200, `Expected fast indexed lookup, took ${searchMs}ms`);

    const cloudTokens = extractSearchTokensForCloud('भारत के प्रधानमंत्री कौन हैं?', 'नरेंद्र मोदी।');
    assert.ok(cloudTokens.length > 0 && cloudTokens.length <= 36);
  });

  it('runs resumable chunked batch imports with interruption recovery, duplicate skipping, read-back verify & non-destructive merge', async () => {
    const olderItem = buildKnowledgeItem({
      id: 'existing_old_1',
      questionText: 'भारत की मुद्रा क्या है?',
      answerText: 'भारतीय रुपया।',
      category: 'General Knowledge',
    });

    const incoming: CloudAiKnowledgeItem[] = [
      // Duplicate of olderItem -> must be skipped safely!
      buildKnowledgeItem({
        id: 'dup_of_old',
        questionText: 'भारत की मुद्रा क्या है?',
        answerText: 'भारतीय रुपया।',
        category: 'General Knowledge',
      }),
    ];
    for (let i = 1; i <= 125; i += 1) {
      incoming.push(
        buildKnowledgeItem({
          id: `new_item_${i}`,
          questionText: `नया सवाल ${i}`,
          answerText: `नया उत्तर ${i}`,
          category: 'Coaching',
        }),
      );
    }

    const cp = createResumableImportCheckpoint({
      incomingItems: incoming,
      existingKnowledgeBase: [olderItem],
      sourceName: 'test_pack.txt',
      category: 'Coaching',
      chunkSize: 50, // 125 items -> 3 chunks (50, 50, 25)
    });

    assert.equal(cp.skippedDuplicates, 1);
    assert.equal(cp.totalUnique, 125);

    const committedChunkPayloads: string[][] = [];
    let savedCheckpoint: ResumableImportCheckpoint | null = null;
    let callCount = 0;

    // Run 1: Fail deliberately on chunk 2 to verify partial progress + checkpoint preservation
    const firstAttempt = await runResumableAiKnowledgeImport({
      checkpoint: cp,
      adminProofHash: '0'.repeat(64),
      existingKnowledgeBase: [olderItem],
      persistCheckpointFn: async (state) => {
        savedCheckpoint = state;
      },
      clearCheckpointFn: async () => {
        savedCheckpoint = null;
      },
      persistLocalCacheFn: async () => {},
      commitChunkFn: async (slice) => {
        callCount += 1;
        if (callCount === 2) {
          return { ok: false, savedIds: [], failedCount: slice.length, error: 'Simulated network drop' };
        }
        const ids = slice.map((x) => x.id);
        committedChunkPayloads.push(ids);
        return { ok: true, savedIds: ids, failedCount: 0 };
      },
      verifyDocsFn: async (sampleIds) => ({ verifiedCount: sampleIds.length, checkedCount: sampleIds.length }),
    });

    assert.equal(firstAttempt.snapshot.status, 'failed');
    assert.equal(firstAttempt.snapshot.committedCount, 50);
    const checkpointAfterFail = savedCheckpoint as ResumableImportCheckpoint | null;
    assert.ok(checkpointAfterFail && checkpointAfterFail.nextOffset === 50);
    // Older existing item is STILL preserved!
    assert.ok(firstAttempt.updatedKnowledgeBase.some((x) => x.id === 'existing_old_1'));

    // Run 2: Resume from savedCheckpoint — must commit remaining 75 items ONLY (50 + 25), verify, and clear checkpoint
    const resumed = await runResumableAiKnowledgeImport({
      checkpoint: checkpointAfterFail!,
      adminProofHash: '0'.repeat(64),
      existingKnowledgeBase: [olderItem],
      persistCheckpointFn: async (state) => {
        savedCheckpoint = state;
      },
      clearCheckpointFn: async () => {
        savedCheckpoint = null;
      },
      persistLocalCacheFn: async () => {},
      commitChunkFn: async (slice) => {
        const ids = slice.map((x) => x.id);
        committedChunkPayloads.push(ids);
        return { ok: true, savedIds: ids, failedCount: 0 };
      },
      verifyDocsFn: async (sampleIds) => ({ verifiedCount: sampleIds.length, checkedCount: sampleIds.length }),
    });

    assert.equal(resumed.snapshot.status, 'completed');
    assert.equal(resumed.snapshot.committedCount, 125);
    assert.equal(savedCheckpoint, null);
    assert.equal(committedChunkPayloads.flat().length, 125);
    assert.ok(resumed.snapshot.verifiedCount > 0);
    assert.equal(resumed.updatedKnowledgeBase.length, 126); // 1 older + 125 new
    assert.equal(
      deduplicateKnowledgeItems(resumed.updatedKnowledgeBase, resumed.updatedKnowledgeBase).unique.length,
      0,
    );
  });

  it('handles 25,000+ knowledge records asynchronously with lazy trigrams and validates short Q&A learning queue items', async () => {
    const rawBulk = Array.from({ length: 25000 }, (_, idx) =>
      `प्रश्न ${idx + 1} = उत्तर क्रमांक ${idx + 1}`,
    ).join('\n');

    const startedParse = Date.now();
    const parsed = await parseDirectBulkTextAsync(rawBulk, 'scale_25k.txt', 'General Knowledge');
    assert.equal(parsed.length, 25000);
    assert.ok(Date.now() - startedParse < 12000);

    const { unique } = await deduplicateKnowledgeItemsAsync(parsed, []);
    assert.equal(unique.length, 25000);

    unique.push(
      buildKnowledgeItem({
        id: 'fav_colour_test',
        questionText: 'What is your favrate colour',
        answerText: 'red',
        category: 'Custom',
      }),
    );

    const stats = getKnowledgeIndexStats(unique);
    assert.equal(stats.docCount, 25001);

    const startedSearch = Date.now();
    const hit = searchAiKnowledgeBase('What is your favourite colour?', unique);
    assert.ok(hit && hit.item.id === 'fav_colour_test');
    assert.ok(Date.now() - startedSearch < 250);

    // Learning Queue accepts short valid answers like "red" while blocking PII
    const shortRes = buildSafeLearningCandidate({
      questionText: 'What is your favrate colour',
      answerText: 'red',
      learningType: 'general_fact',
      consentGranted: true,
    });
    assert.equal(shortRes.accepted, true);
  });
});

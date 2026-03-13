import React, { useState, useMemo } from 'react';
import { Search, Eye, Target, Shield, AlertTriangle, Trophy, BookOpen, Lightbulb, Swords, Info } from 'lucide-react';

// --- 位置学数据源 ---
const POSITIONAL_DATA = {
  threeRows: [
    { name: '三行 A', seats: [1, 2, 3, 7, 8, 9] },
    { name: '三行 B', seats: [2, 3, 4, 8, 9, 10] },
    { name: '三行 C', seats: [3, 4, 5, 9, 10, 11] },
    { name: '三行 D', seats: [4, 5, 6, 10, 11, 12] },
    { name: '三行 E', seats: [5, 6, 1, 11, 12, 7] },
    { name: '三行 F', seats: [6, 1, 2, 12, 7, 8] }
  ],
  fourQuadrants: [
    { name: '上阵', seats: [1, 7, 4, 10] },
    { name: '中阵', seats: [2, 8, 5, 11] },
    { name: '下阵', seats: [3, 9, 6, 12] }
  ],
  triangles: [
    { name: 'T1', seats: [1, 5, 9] },
    { name: 'T2', seats: [2, 6, 10] },
    { name: 'T3', seats: [3, 7, 11] },
    { name: 'T4', seats: [4, 8, 12] }
  ]
};

const ROLES_SETUP = [
  '预言家', '女巫', '猎人', '白痴',
  '村民', '村民', '村民', '村民',
  '狼人', '狼人', '狼人', '狼人'
];

function cryptoShuffle<T>(array: T[]): T[] {
  const arr = [...array];
  for (let i = arr.length - 1; i > 0; i--) {
    const randomBuffer = new Uint32Array(1);
    window.crypto.getRandomValues(randomBuffer);
    const j = randomBuffer[0] % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

type Player = {
  id: number;
  role: string;
  isWolf: boolean;
  revealed: boolean;
  isSeer: boolean;
  isFakeSeer: boolean;
  guessStatus: 'correct-wolf' | 'correct-good' | 'wrong-wolf' | 'wrong-good' | 'revealed' | null;
};

type Log = {
  type: 'sys' | 'success' | 'error' | 'info' | 'hint';
  msg: string;
};

type Recommendation = {
  seat: number;
  score: number;
  reasons: string[];
};

export default function App() {
  const [gameState, setGameState] = useState<'idle' | 'seer-check' | 'playing' | 'finished'>('idle');
  const [gameMode, setGameMode] = useState<'practice' | 'competitive'>('practice');
  const [players, setPlayers] = useState<Player[]>([]);
  const [logs, setLogs] = useState<Log[]>([]);
  const [activeHighlight, setActiveHighlight] = useState<{ category: string, name: string, seats: number[] } | null>(null);
  const [selectedPlayer, setSelectedPlayer] = useState<Player | null>(null);

  const [highlights, setHighlights] = useState<string[]>([]);
  const [mistakes, setMistakes] = useState<string[]>([]);
  const [reveals, setReveals] = useState<string[]>([]);

  const [showRecommendations, setShowRecommendations] = useState(true);
  const [viewMode, setViewMode] = useState<'offline' | 'online'>('offline');

  const startGame = (mode: 'practice' | 'competitive') => {
    setGameMode(mode);
    const shuffledRoles = cryptoShuffle(ROLES_SETUP);
    let seerId = -1;
    let wolfIds: number[] = [];

    const initialPlayers: Player[] = shuffledRoles.map((role, index) => {
      const id = index + 1;
      const isWolf = role === '狼人';
      if (role === '预言家') seerId = id;
      if (isWolf) wolfIds.push(id);
      
      return {
        id,
        role,
        isWolf,
        revealed: false,
        isSeer: role === '预言家',
        isFakeSeer: false,
        guessStatus: null
      };
    });

    const randomBuffer = new Uint32Array(1);
    window.crypto.getRandomValues(randomBuffer);
    const fakeSeerIndex = randomBuffer[0] % wolfIds.length;
    const fakeSeerId = wolfIds[fakeSeerIndex];

    const finalPlayers = initialPlayers.map(p => {
      if (p.id === seerId || p.id === fakeSeerId) {
        return {
          ...p,
          revealed: true,
          isFakeSeer: p.id === fakeSeerId,
          guessStatus: 'revealed' as const
        };
      }
      return p;
    });

    setPlayers(finalPlayers);
    setGameState('seer-check');
    setLogs([{ type: 'sys', msg: `【${mode === 'practice' ? '练习模式' : '比赛模式'}】游戏开始！位置学坐标已就绪：${seerId}号为真预言家，${fakeSeerId}号为悍跳狼。请作为预言家查验一张牌。` }]);
    setHighlights([]);
    setMistakes([]);
    setReveals([]);
    setActiveHighlight(null);
    setSelectedPlayer(null);
    setShowRecommendations(true);
  };

  const addLog = (type: Log['type'], msg: string) => {
    setLogs(prev => [{ type, msg }, ...prev]);
  };

  const checkGameOver = (currentPlayers: Player[]) => {
    const revealedWolves = currentPlayers.filter(p => p.isWolf && p.revealed).length;
    if (revealedWolves >= 4) {
      setGameState('finished');
      addLog('sys', '四个狼人已全部找到，游戏结束！');
    }
  };

  const handleAction = (action: 'guess-wolf' | 'guess-good' | 'reveal') => {
    if (!selectedPlayer) return;
    const p = players.find(player => player.id === selectedPlayer.id)!;
    let newStatus: Player['guessStatus'] = null;
    
    if (action === 'guess-wolf') {
      if (p.isWolf) {
        addLog('success', `【高光】你准确盲猜中了 ${p.id} 号是狼人！`);
        setHighlights(prev => [...prev, `${p.id}号(狼人)`]);
        newStatus = 'correct-wolf';
      } else {
        addLog('error', `【猜错】你认为 ${p.id} 号是狼，但他其实是 ${p.role}！`);
        setMistakes(prev => [...prev, `误认${p.id}号为狼(实为${p.role})`]);
        newStatus = 'wrong-wolf';
      }
    } else if (action === 'guess-good') {
      if (!p.isWolf) {
        addLog('success', `【正确】你认下 ${p.id} 号是好人，他确实是 ${p.role}。`);
        newStatus = 'correct-good';
      } else {
        addLog('error', `【翻车】你保下 ${p.id} 号是好人，但他竟然是狼人！`);
        setMistakes(prev => [...prev, `误保${p.id}号为好人(实为狼人)`]);
        newStatus = 'wrong-good';
      }
    } else if (action === 'reveal') {
      addLog('info', `你直接翻开了 ${p.id} 号的底牌：${p.role}。`);
      setReveals(prev => [...prev, `直接翻开${p.id}号(${p.role})`]);
      newStatus = 'revealed';
    }

    const updatedPlayers = players.map(player => 
      player.id === p.id 
        ? { ...player, revealed: true, guessStatus: newStatus }
        : player
    );

    setPlayers(updatedPlayers);
    setSelectedPlayer(null);
    checkGameOver(updatedPlayers);
  };

  const toggleHighlightGroup = (category: string, item: { name: string, seats: number[] }) => {
    if (activeHighlight && activeHighlight.name === item.name) {
      setActiveHighlight(null);
    } else {
      setActiveHighlight({ category, name: item.name, seats: item.seats });
    }
  };

  const getSeatStyle = (index: number) => {
    const totalSeats = 12;
    const angle = ((index) * (360 / totalSeats) - 90) * (Math.PI / 180);
    const radius = 140;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    return {
      transform: `translate(calc(${x}px - 50%), calc(${y}px - 50%))`,
      left: '50%',
      top: '50%',
    };
  };

  // Calculate best next moves based on rules
  const recommendations = useMemo(() => {
    if (gameState !== 'playing' || gameMode !== 'practice') return [];

    const revealedWolves = players.filter(p => p.revealed && p.isWolf).map(p => p.id);
    const unrevealedSeats = players.filter(p => !p.revealed).map(p => p.id);
    
    if (revealedWolves.length === 0 || unrevealedSeats.length === 0) return [];

    const scores = new Map<number, { score: number, reasons: string[] }>();
    
    unrevealedSeats.forEach(seat => {
      scores.set(seat, { score: 0, reasons: [] });
    });

    // 1. 三行定律 (Three Rows) - 90% probability
    // Find the row with the most revealed wolves
    let bestRow = { name: '', seats: [] as number[], wolfCount: 0 };
    POSITIONAL_DATA.threeRows.forEach(row => {
      const wolfCount = row.seats.filter(s => revealedWolves.includes(s)).length;
      if (wolfCount > bestRow.wolfCount) {
        bestRow = { ...row, wolfCount };
      }
    });

    if (bestRow.wolfCount > 0) {
      unrevealedSeats.forEach(seat => {
        if (bestRow.seats.includes(seat)) {
          const current = scores.get(seat)!;
          current.score += 3;
          current.reasons.push(`【三行定律】位于主战场 [${bestRow.name}] (包含${bestRow.wolfCount}匹已知狼)`);
        }
      });
    }

    // 2. 三角定律 (Triangles) - 85% probability of double wolves
    revealedWolves.forEach(wolfSeat => {
      const triangle = POSITIONAL_DATA.triangles.find(t => t.seats.includes(wolfSeat));
      if (triangle) {
        unrevealedSeats.forEach(seat => {
          if (triangle.seats.includes(seat)) {
            const current = scores.get(seat)!;
            current.score += 4; // High weight for triangle partners
            current.reasons.push(`【三角定律】是已知狼人 ${wolfSeat} 号的三角搭子 [${triangle.name}]`);
          }
        });
      }
    });

    // 3. 四象大法 (Four Quadrants) - Ensure distribution
    const quadrantsWithWolves = new Set<string>();
    revealedWolves.forEach(wolfSeat => {
      const quad = POSITIONAL_DATA.fourQuadrants.find(q => q.seats.includes(wolfSeat));
      if (quad) quadrantsWithWolves.add(quad.name);
    });

    // If wolves are concentrated, prioritize empty quadrants
    if (quadrantsWithWolves.size > 0 && quadrantsWithWolves.size < 3) {
      POSITIONAL_DATA.fourQuadrants.forEach(quad => {
        if (!quadrantsWithWolves.has(quad.name)) {
          unrevealedSeats.forEach(seat => {
            if (quad.seats.includes(seat)) {
              const current = scores.get(seat)!;
              current.score += 2;
              current.reasons.push(`【四象防偏】[${quad.name}] 目前没有发现狼人，大概率产狼`);
            }
          });
        }
      });
    }

    // Convert to array and sort by score
    const result: Recommendation[] = [];
    scores.forEach((data, seat) => {
      if (data.score > 0) {
        result.push({ seat, score: data.score, reasons: data.reasons });
      }
    });

    return result.sort((a, b) => b.score - a.score);
  }, [players, gameState, gameMode]);

  const bestRecommendations = recommendations.filter(r => r.score === recommendations[0]?.score);

  return (
    <div className="min-h-screen bg-slate-900 text-slate-200 p-4 font-sans selection:bg-indigo-500/30">
      <div className="max-w-6xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 左侧：游戏主区域 */}
        <div className="lg:col-span-2 space-y-4">
          <div className="bg-slate-800 rounded-xl p-6 shadow-xl border border-slate-700 relative">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center mb-8 gap-4">
              <div>
                <h1 className="text-2xl font-bold text-white flex items-center gap-2">
                  <Target className="w-6 h-6 text-indigo-400" />
                  狼人杀位置学模拟器
                </h1>
                <p className="text-sm text-slate-400 mt-1">
                  12人预女猎白 | 纯随机发牌 | 三四两三练习
                </p>
              </div>
              <div className="flex gap-2">
                <button 
                  onClick={() => startGame('practice')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors font-medium ${gameMode === 'practice' && gameState !== 'idle' ? 'bg-indigo-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
                >
                  <Lightbulb className="w-4 h-4" />
                  练习模式
                </button>
                <button 
                  onClick={() => startGame('competitive')}
                  className={`flex items-center gap-2 px-4 py-2 rounded-lg transition-colors font-medium ${gameMode === 'competitive' && gameState !== 'idle' ? 'bg-rose-600 text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
                >
                  <Swords className="w-4 h-4" />
                  比赛模式
                </button>
              </div>
            </div>

            {/* 视图模式切换 */}
            <div className="flex justify-center mb-4">
              <div className="bg-slate-900 p-1 rounded-lg flex gap-1">
                <button
                  onClick={() => setViewMode('offline')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'offline' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  面杀模式 (圆桌)
                </button>
                <button
                  onClick={() => setViewMode('online')}
                  className={`px-4 py-1.5 rounded-md text-sm font-medium transition-colors ${viewMode === 'online' ? 'bg-slate-700 text-white shadow' : 'text-slate-400 hover:text-slate-200'}`}
                >
                  网杀模式 (两列)
                </button>
              </div>
            </div>

            {/* 推荐面板 (固定在左侧) */}
            {gameMode === 'practice' && gameState !== 'idle' && gameState !== 'finished' && (
              <div className="absolute left-4 top-24 z-40">
                {!showRecommendations ? (
                  <button 
                    onClick={() => setShowRecommendations(true)}
                    className="bg-amber-500 hover:bg-amber-400 text-white p-2 rounded-full shadow-lg transition-transform hover:scale-110 animate-bounce"
                    title="显示推荐排查位"
                  >
                    <Lightbulb className="w-5 h-5" />
                  </button>
                ) : (
                  <div className="bg-slate-800 border border-amber-500/50 rounded-xl shadow-2xl w-56 overflow-hidden animate-in slide-in-from-left-4 fade-in">
                    <div className="bg-amber-900/30 border-b border-amber-500/30 p-2 flex justify-between items-center">
                      <div className="flex items-center gap-1 text-amber-400 font-bold text-xs">
                        <Lightbulb className="w-4 h-4" /> 推荐排查位
                      </div>
                      <button 
                        onClick={() => setShowRecommendations(false)}
                        className="text-slate-400 hover:text-white transition-colors"
                      >
                        ×
                      </button>
                    </div>
                    <div className="p-3 max-h-64 overflow-y-auto custom-scrollbar">
                      {bestRecommendations.length > 0 ? (
                        <div className="space-y-3">
                          {bestRecommendations.map((rec, idx) => (
                            <div key={idx} className="bg-slate-900/50 rounded-lg p-2 border border-slate-700">
                              <div className="font-bold text-white text-sm mb-1 flex items-center gap-2">
                                <span className="bg-amber-500 text-slate-900 w-5 h-5 rounded-full flex items-center justify-center text-xs">{rec.seat}</span>
                                号玩家
                              </div>
                              <ul className="text-[10px] text-slate-300 space-y-1">
                                {rec.reasons.map((reason, i) => (
                                  <li key={i} className="leading-tight flex items-start gap-1">
                                    <span className="text-amber-500 mt-0.5">•</span>
                                    <span>{reason}</span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="text-xs text-slate-500 text-center py-4">暂无明确推荐，请先查验或盲猜</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 座位表区域 */}
            <div className={`relative w-full mx-auto my-8 ${viewMode === 'offline' ? 'aspect-square max-w-[400px]' : 'max-w-[300px] h-[500px]'}`}>
              {/* 中心提示信息 */}
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none z-0">
                {gameState === 'idle' ? (
                  <p className="text-slate-500">选择模式开始游戏</p>
                ) : gameState === 'seer-check' ? (
                  <div className="text-amber-400 text-sm font-bold animate-pulse bg-slate-900/80 p-4 rounded-xl backdrop-blur-sm border border-amber-500/30">
                    <p>请选择一张牌</p>
                    <p>进行预言家查验</p>
                  </div>
                ) : (
                  <div className="text-slate-400 text-sm bg-slate-900/80 p-4 rounded-xl backdrop-blur-sm border border-slate-700">
                    <p>已找狼人: <span className="text-red-400 font-bold text-lg">{players.filter(p=>p.isWolf && p.revealed).length} / 4</span></p>
                    <p className="text-xs mt-1 opacity-70">{gameMode === 'practice' ? '练习模式 (含提示)' : '比赛模式 (无提示)'}</p>
                  </div>
                )}
              </div>

              {/* 渲染12个座位 */}
              {players.map((p, index) => {
                const isHighlighted = activeHighlight && activeHighlight.seats.includes(p.id);
                const isRecommended = bestRecommendations.some(r => r.seat === p.id);
                
                let bgColor = 'bg-slate-700';
                let borderColor = 'border-slate-600';
                let textColor = 'text-slate-300';
                let ring = '';

                if (p.revealed) {
                  if (p.isSeer) {
                    bgColor = 'bg-blue-900/50'; borderColor = 'border-blue-500'; textColor = 'text-blue-300';
                  } else if (p.isFakeSeer) {
                    bgColor = 'bg-red-900/50'; borderColor = 'border-red-500'; textColor = 'text-red-300';
                  } else if (p.isWolf) {
                    bgColor = 'bg-red-900/30'; borderColor = 'border-red-500/50'; textColor = 'text-red-400';
                  } else {
                    bgColor = 'bg-emerald-900/30'; borderColor = 'border-emerald-500/50'; textColor = 'text-emerald-400';
                  }
                }

                if (isHighlighted) {
                  ring = 'ring-4 ring-indigo-500 ring-opacity-60 shadow-[0_0_15px_rgba(99,102,241,0.5)]';
                } else if (isRecommended && !p.revealed && showRecommendations) {
                  ring = 'ring-2 ring-amber-500 ring-opacity-80 animate-pulse';
                }

                // 计算座位位置
                let seatStyle = {};
                if (viewMode === 'offline') {
                  // 圆桌模式
                  const totalSeats = 12;
                  const angle = ((index) * (360 / totalSeats) - 90) * (Math.PI / 180);
                  const radius = 140;
                  const x = Math.cos(angle) * radius;
                  const y = Math.sin(angle) * radius;
                  seatStyle = {
                    transform: `translate(calc(${x}px - 50%), calc(${y}px - 50%))`,
                    left: '50%',
                    top: '50%',
                  };
                } else {
                  // 网杀模式 (两列)
                  // 1-6在左，7-12在右
                  const isLeft = p.id <= 6;
                  const row = isLeft ? p.id - 1 : p.id - 7;
                  const colWidth = 120;
                  const rowHeight = 80;
                  
                  seatStyle = {
                    left: isLeft ? '20%' : '80%',
                    top: `${row * rowHeight + 50}px`,
                    transform: 'translate(-50%, -50%)'
                  };
                }

                return (
                  <div 
                    key={p.id}
                    className={`absolute w-14 h-14 sm:w-16 sm:h-16 rounded-full flex flex-col items-center justify-center cursor-pointer transition-all duration-300 border-2 z-10 ${bgColor} ${borderColor} ${textColor} ${ring} hover:scale-110`}
                    style={seatStyle}
                    onClick={() => {
                      if (gameState === 'seer-check' && !p.revealed) {
                        const updatedPlayers = players.map(player => 
                          player.id === p.id 
                            ? { ...player, revealed: true, guessStatus: 'revealed' as const }
                            : player
                        );
                        setPlayers(updatedPlayers);
                        setGameState('playing');
                        addLog('info', `预言家查验了 ${p.id} 号，他的真实身份是 ${p.role}。`);
                        checkGameOver(updatedPlayers);
                      } else if (gameState === 'playing' && !p.revealed) {
                        setSelectedPlayer(p);
                      }
                    }}
                  >
                    <span className="font-bold text-lg leading-none">{p.id}</span>
                    <span className="text-[10px] leading-tight font-medium mt-1">
                      {p.revealed ? p.role : '未知'}
                    </span>
                    {p.isFakeSeer && <span className="absolute -top-2 -right-2 bg-red-600 text-white text-[8px] px-1 py-0.5 rounded">悍跳</span>}
                    {p.isSeer && <span className="absolute -top-2 -right-2 bg-blue-600 text-white text-[8px] px-1 py-0.5 rounded">真预</span>}
                  </div>
                );
              })}
            </div>

            {/* 操作弹窗 */}
            {selectedPlayer && (
              <div className="absolute inset-0 bg-slate-900/80 backdrop-blur-sm flex items-center justify-center z-50 rounded-xl">
                <div className="bg-slate-800 p-6 rounded-2xl border border-slate-700 shadow-2xl max-w-sm w-full text-center transform animate-in fade-in zoom-in duration-200">
                  <h3 className="text-xl font-bold text-white mb-2">判定 {selectedPlayer.id} 号玩家</h3>
                  <p className="text-slate-400 text-sm mb-4">位置学判断：该玩家的身份是？</p>
                  
                  {/* 针对当前选中玩家的提示 */}
                  {gameMode === 'practice' && recommendations.find(r => r.seat === selectedPlayer.id) && (
                    <div className="mb-4 bg-amber-900/20 border border-amber-500/30 rounded-lg p-3 text-left">
                      <div className="flex items-center gap-1 text-amber-400 font-bold text-xs mb-2">
                        <Info className="w-4 h-4" /> 位置学分析：
                      </div>
                      <ul className="text-xs text-slate-300 space-y-1">
                        {recommendations.find(r => r.seat === selectedPlayer.id)?.reasons.map((reason, i) => (
                          <li key={i}>{reason}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  
                  <div className="grid grid-cols-2 gap-3 mb-4">
                    <button onClick={() => handleAction('guess-good')} className="flex flex-col items-center justify-center p-3 bg-emerald-900/30 hover:bg-emerald-800/50 border border-emerald-500/30 rounded-xl text-emerald-400 transition-colors">
                      <Shield className="w-6 h-6 mb-1" />
                      <span className="font-medium">盲猜好人</span>
                    </button>
                    <button onClick={() => handleAction('guess-wolf')} className="flex flex-col items-center justify-center p-3 bg-red-900/30 hover:bg-red-800/50 border border-red-500/30 rounded-xl text-red-400 transition-colors">
                      <AlertTriangle className="w-6 h-6 mb-1" />
                      <span className="font-medium">盲猜狼人</span>
                    </button>
                  </div>
                  
                  <button onClick={() => handleAction('reveal')} className="w-full flex items-center justify-center p-3 bg-slate-700 hover:bg-slate-600 border border-slate-600 rounded-xl text-slate-300 transition-colors mb-3">
                    <Eye className="w-5 h-5 mr-2" />
                    放弃推演，直接翻牌
                  </button>
                  
                  <button onClick={() => setSelectedPlayer(null)} className="w-full py-2 text-slate-500 hover:text-slate-300 text-sm">
                    取消
                  </button>
                </div>
              </div>
            )}

            {/* 游戏结束结算面板 */}
            {gameState === 'finished' && (
              <div className="absolute inset-0 bg-slate-900/95 backdrop-blur-md flex flex-col items-center justify-start z-40 rounded-xl p-6 text-center animate-in fade-in overflow-y-auto custom-scrollbar">
                <Trophy className="w-12 h-12 text-yellow-400 mb-2 shrink-0" />
                <h2 className="text-2xl font-bold text-white mb-1 shrink-0">复盘结算</h2>
                <p className="text-slate-300 mb-6 shrink-0">4 匹狼人已全部现身！</p>
                
                <div className="w-full max-w-md grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6 text-left shrink-0">
                  <div className="bg-slate-800 p-3 rounded-xl border border-emerald-500/30">
                    <h4 className="text-emerald-400 font-bold flex items-center gap-1 mb-2 text-sm">
                      <Target className="w-4 h-4" /> 高光盲狙
                    </h4>
                    {highlights.length > 0 ? (
                      <ul className="text-xs text-slate-300 space-y-1 list-disc list-inside">
                        {highlights.map((h, i) => <li key={i}>{h}</li>)}
                      </ul>
                    ) : <p className="text-slate-500 text-xs">无高光盲猜</p>}
                  </div>
                  <div className="bg-slate-800 p-3 rounded-xl border border-red-500/30">
                    <h4 className="text-red-400 font-bold flex items-center gap-1 mb-2 text-sm">
                      <AlertTriangle className="w-4 h-4" /> 翻车错盘
                    </h4>
                    {mistakes.length > 0 ? (
                      <ul className="text-xs text-slate-300 space-y-1 list-disc list-inside">
                        {mistakes.map((m, i) => <li key={i}>{m}</li>)}
                      </ul>
                    ) : <p className="text-slate-500 text-xs">逻辑缜密，毫无破绽</p>}
                  </div>
                  <div className="bg-slate-800 p-3 rounded-xl border border-blue-500/30">
                    <h4 className="text-blue-400 font-bold flex items-center gap-1 mb-2 text-sm">
                      <Eye className="w-4 h-4" /> 直接翻牌 ({reveals.length}次)
                    </h4>
                    {reveals.length > 0 ? (
                      <ul className="text-xs text-slate-300 space-y-1 list-disc list-inside">
                        {reveals.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    ) : <p className="text-slate-500 text-xs">全凭推理，未看底牌</p>}
                  </div>
                </div>

                {/* 全场身份公布 */}
                <div className="w-full max-w-md bg-slate-800 p-4 rounded-xl border border-slate-700 mb-6 shrink-0">
                  <h4 className="text-white font-bold mb-3 text-sm border-b border-slate-700 pb-2">全场身份分布</h4>
                  <div className="grid grid-cols-2 gap-x-8 gap-y-2 text-xs">
                    {[0, 1, 2, 3, 4, 5].flatMap(i => [players[i], players[i + 6]]).map(p => (
                      <div key={p.id} className={`p-1.5 rounded flex justify-between items-center px-3 ${p.isWolf ? 'bg-red-900/30 text-red-400 border border-red-500/30' : p.isSeer ? 'bg-blue-900/30 text-blue-400 border border-blue-500/30' : 'bg-slate-700 text-slate-300'}`}>
                        <span className="font-bold">{p.id}号</span>
                        <span>{p.role}</span>
                      </div>
                    ))}
                  </div>
                </div>
                
                <div className="flex gap-4 shrink-0 pb-4">
                  <button 
                    onClick={() => startGame('practice')}
                    className="px-6 py-2 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-full transition-colors shadow-lg shadow-indigo-500/30 text-sm"
                  >
                    再练一局 (练习)
                  </button>
                  <button 
                    onClick={() => startGame('competitive')}
                    className="px-6 py-2 bg-rose-600 hover:bg-rose-500 text-white font-bold rounded-full transition-colors shadow-lg shadow-rose-500/30 text-sm"
                  >
                    再练一局 (比赛)
                  </button>
                </div>
              </div>
            )}
          </div>
          
          {/* 日志记录区 */}
          <div className="bg-slate-800 rounded-xl p-4 shadow-xl border border-slate-700 h-48 flex flex-col">
            <h3 className="text-sm font-bold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-2">
              <Search className="w-4 h-4" /> 动作日志
            </h3>
            <div className="flex-1 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
              {logs.length === 0 && <p className="text-slate-600 text-sm italic">暂无动态...</p>}
              {logs.map((log, i) => (
                <div key={i} className={`text-sm p-2 rounded ${
                  log.type === 'sys' ? 'bg-indigo-900/20 text-indigo-300 border-l-2 border-indigo-500' :
                  log.type === 'success' ? 'bg-emerald-900/20 text-emerald-300 border-l-2 border-emerald-500' :
                  log.type === 'error' ? 'bg-red-900/20 text-red-300 border-l-2 border-red-500' :
                  log.type === 'hint' ? 'bg-amber-900/20 text-amber-300 border-l-2 border-amber-500' :
                  'bg-slate-700/30 text-slate-300 border-l-2 border-slate-500'
                }`}>
                  {log.msg}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* 右侧：位置学辅助工具面板 */}
        <div className="bg-slate-800 rounded-xl p-5 shadow-xl border border-slate-700 h-fit">
          <div className="flex items-center gap-2 mb-4 pb-4 border-b border-slate-700">
            <BookOpen className="w-5 h-5 text-indigo-400" />
            <h2 className="text-lg font-bold text-white">位置学辅助面板</h2>
          </div>
          <p className="text-xs text-slate-400 mb-6">
            点击下方标签，在左侧快速高亮对应的模型组合，辅助你的缩圈排坑。
          </p>

          <div className="space-y-6">
            {/* 三行缩圈 */}
            <div>
              <h3 className="text-sm font-bold text-slate-300 mb-2 flex items-center justify-between">
                1. 三行缩圈 (覆盖排查)
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {POSITIONAL_DATA.threeRows.map((item, idx) => {
                  const isActive = activeHighlight?.name === item.name;
                  return (
                    <button
                      key={idx}
                      onClick={() => toggleHighlightGroup('threeRows', item)}
                      className={`relative text-xs py-1.5 px-2 rounded border transition-colors ${
                        isActive 
                        ? 'bg-indigo-600 border-indigo-400 text-white shadow-[0_0_10px_rgba(99,102,241,0.5)]' 
                        : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'
                      }`}
                    >
                      {item.name}: {item.seats.join('-')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 四象防偏 */}
            <div>
              <h3 className="text-sm font-bold text-slate-300 mb-2">2. 四象防偏 (上中下校验)</h3>
              <div className="grid grid-cols-3 gap-2">
                {POSITIONAL_DATA.fourQuadrants.map((item, idx) => {
                  const isActive = activeHighlight?.name === item.name;
                  return (
                    <button
                      key={idx}
                      onClick={() => toggleHighlightGroup('fourQuadrants', item)}
                      className={`text-xs py-1.5 px-2 rounded border transition-colors ${
                        isActive 
                        ? 'bg-indigo-600 border-indigo-400 text-white shadow-[0_0_10px_rgba(99,102,241,0.5)]' 
                        : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'
                      }`}
                    >
                      {item.name}<br/>{item.seats.join('-')}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 三角找搭子 */}
            <div>
              <h3 className="text-sm font-bold text-slate-300 mb-2">3. 三角找搭子 (拼组合)</h3>
              <div className="grid grid-cols-2 gap-2">
                {POSITIONAL_DATA.triangles.map((item, idx) => {
                  const isActive = activeHighlight?.name === item.name;
                  return (
                    <button
                      key={idx}
                      onClick={() => toggleHighlightGroup('triangles', item)}
                      className={`text-xs py-1.5 px-2 rounded border transition-colors ${
                        isActive 
                        ? 'bg-indigo-600 border-indigo-400 text-white shadow-[0_0_10px_rgba(99,102,241,0.5)]' 
                        : 'bg-slate-700 border-slate-600 text-slate-300 hover:bg-slate-600'
                      }`}
                    >
                      {item.name}: {item.seats.join(',')}
                    </button>
                  );
                })}
              </div>
            </div>
            
            <div className="bg-slate-900/50 p-3 rounded-lg border border-slate-700">
              <h4 className="text-xs font-bold text-indigo-400 mb-1">实战流程提示：</h4>
              <ol className="text-[11px] text-slate-400 space-y-1 list-decimal list-inside">
                <li>起跳定两点（已标出真假预）</li>
                <li>用<strong>三行</strong>框定6人主战场</li>
                <li>锁定疑狼，用<strong>三角</strong>找搭子</li>
                <li>检查狼坑，用<strong>四象</strong>防偏科</li>
              </ol>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

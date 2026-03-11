import React, { useState, useEffect } from 'react';
import { 
  LayoutDashboard, 
  FileText, 
  Briefcase, 
  TrendingUp, 
  BookOpen, 
  User as UserIcon, 
  LogOut, 
  Upload, 
  CheckCircle2, 
  AlertCircle, 
  ArrowRight,
  Download,
  Plus,
  History,
  Camera,
  Search,
  ChevronRight,
  Award,
  Clock,
  ExternalLink
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  PieChart, 
  Pie, 
  Cell, 
  ResponsiveContainer, 
  BarChart, 
  Bar, 
  XAxis, 
  YAxis, 
  Tooltip,
  Legend
} from 'recharts';
import { analyzeResume, parseResumeFromImage, AnalysisResult } from './services/geminiService';
import { User, AnalysisRecord, ProgressRecord } from './types';
import Markdown from 'react-markdown';
import { jsPDF } from 'jspdf';
import html2canvas from 'html2canvas';

// --- Components ---

const Button = ({ children, onClick, variant = 'primary', className = '', disabled = false, type = 'button' }: any) => {
  const base = "px-4 py-2 rounded-xl font-medium transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed";
  const variants: any = {
    primary: "bg-indigo-600 text-white hover:bg-indigo-700 shadow-sm",
    secondary: "bg-white text-gray-700 border border-gray-200 hover:bg-gray-50",
    outline: "border-2 border-indigo-600 text-indigo-600 hover:bg-indigo-50",
    ghost: "text-gray-500 hover:bg-gray-100",
    danger: "bg-red-50 text-red-600 hover:bg-red-100"
  };
  return (
    <button type={type} disabled={disabled} onClick={onClick} className={`${base} ${variants[variant]} ${className}`}>
      {children}
    </button>
  );
};

const Card = ({ children, className = '' }: any) => (
  <div className={`bg-white rounded-2xl border border-gray-100 shadow-sm p-6 ${className}`}>
    {children}
  </div>
);

const Input = ({ label, ...props }: any) => (
  <div className="space-y-1.5">
    {label && <label className="text-sm font-medium text-gray-700">{label}</label>}
    <input 
      {...props} 
      className="w-full px-4 py-2.5 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent outline-none transition-all"
    />
  </div>
);

// --- App Logic ---

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [view, setView] = useState<'splash' | 'auth' | 'dashboard' | 'upload' | 'job' | 'result' | 'roadmap' | 'profile' | 'history' | 'connect'>('splash');
  const [loading, setLoading] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [hasApiKey, setHasApiKey] = useState<boolean | null>(null);
  
  // Form States
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  
  // Analysis States
  const [resumeText, setResumeText] = useState('');
  const [jobDescription, setJobDescription] = useState('');
  const [selectedRole, setSelectedRole] = useState('');
  const [analysisResult, setAnalysisResult] = useState<AnalysisResult | null>(null);
  const [history, setHistory] = useState<AnalysisRecord[]>([]);
  const [progress, setProgress] = useState<ProgressRecord[]>([]);

  useEffect(() => {
    checkApiKey();
  }, []);

  const checkApiKey = async () => {
    if (typeof window !== 'undefined' && (window as any).aistudio) {
      const hasKey = await (window as any).aistudio.hasSelectedApiKey();
      setHasApiKey(hasKey);
    } else {
      setHasApiKey(true); // Fallback for local dev if env var is set
    }
  };

  const handleConnectKey = async () => {
    if ((window as any).aistudio) {
      await (window as any).aistudio.openSelectKey();
      setHasApiKey(true);
      if (view === 'connect') setView('auth');
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => {
      if (view === 'splash') {
        if (hasApiKey === false) {
          setView('connect');
        } else {
          setView('auth');
        }
      }
    }, 2000);
    return () => clearTimeout(timer);
  }, [view, hasApiKey]);

  useEffect(() => {
    if (user) {
      fetchHistory();
      fetchProgress();
    }
  }, [user]);

  const fetchHistory = async () => {
    if (!user) return;
    const res = await fetch(`/api/analyses/${user.id}`);
    const data = await res.json();
    setHistory(data);
  };

  const fetchProgress = async () => {
    if (!user) return;
    const res = await fetch(`/api/progress/${user.id}`);
    const data = await res.json();
    setProgress(data);
  };

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const endpoint = authMode === 'login' ? '/api/auth/login' : '/api/auth/signup';
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password, name })
      });
      const data = await res.json();
      if (res.ok) {
        setUser(data);
        setView('dashboard');
      } else {
        alert(data.error);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setLoading(true);
    const formData = new FormData();
    formData.append('file', file);

    try {
      const res = await fetch('/api/parse-resume', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.type === 'text') {
        setResumeText(data.text);
      } else if (data.type === 'image') {
        const text = await parseResumeFromImage(data.data);
        setResumeText(text);
      }
      setView('job');
    } catch (error) {
      alert("Failed to parse resume");
    } finally {
      setLoading(false);
    }
  };

  const runAnalysis = async () => {
    if (!resumeText || (!jobDescription && !selectedRole)) return;
    setLoading(true);
    try {
      const finalJD = jobDescription || `Job Role: ${selectedRole}`;
      const result = await analyzeResume(resumeText, finalJD);
      setAnalysisResult(result);
      
      // Save to history
      await fetch('/api/save-analysis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: user?.id,
          job_role: selectedRole || 'Custom JD',
          resume_text: resumeText,
          analysis_json: result
        })
      });
      
      fetchHistory();
      setView('result');
    } catch (error) {
      alert("Analysis failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const updateSkillProgress = async (skill: string, status: 'Learning' | 'Completed') => {
    await fetch('/api/progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_id: user?.id, skill_name: skill, status })
    });
    fetchProgress();
  };

  const downloadPDF = async () => {
    const element = document.getElementById('report-content');
    if (!element) return;
    const canvas = await html2canvas(element);
    const imgData = canvas.toDataURL('image/png');
    const pdf = new jsPDF('p', 'mm', 'a4');
    const imgProps = pdf.getImageProperties(imgData);
    const pdfWidth = pdf.internal.pageSize.getWidth();
    const pdfHeight = (imgProps.height * pdfWidth) / imgProps.width;
    pdf.addImage(imgData, 'PNG', 0, 0, pdfWidth, pdfHeight);
    pdf.save('SkillGapReport.pdf');
  };

  // --- Views ---

  if (view === 'splash') {
    return (
      <div className="h-screen bg-indigo-600 flex flex-col items-center justify-center text-white p-6">
        <motion.div 
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.5 }}
          className="bg-white/20 p-6 rounded-3xl backdrop-blur-md mb-6"
        >
          <TrendingUp size={64} />
        </motion.div>
        <h1 className="text-3xl font-bold mb-2">Skill Gap Analyzer</h1>
        <p className="text-indigo-100 text-center max-w-xs">AI-powered career assistant for the next generation of professionals.</p>
      </div>
    );
  }

  if (view === 'connect') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6">
        <Card className="w-full max-w-md text-center">
          <div className="bg-indigo-100 w-16 h-16 rounded-2xl flex items-center justify-center text-indigo-600 mx-auto mb-6">
            <TrendingUp size={32} />
          </div>
          <h2 className="text-2xl font-bold text-gray-900 mb-2">Connect Google Cloud</h2>
          <p className="text-gray-500 mb-8">To use AI features, you need to connect your Google Cloud project via an API key.</p>
          
          <div className="bg-amber-50 border border-amber-100 rounded-xl p-4 mb-8 text-left">
            <p className="text-xs text-amber-800 leading-relaxed">
              <strong>Note:</strong> You must select an API key from a paid Google Cloud project. 
              Visit <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="underline font-bold">billing documentation</a> for more info.
            </p>
          </div>

          <Button onClick={handleConnectKey} className="w-full py-4 rounded-2xl">
            Select API Key
          </Button>
        </Card>
      </div>
    );
  }

  if (view === 'auth') {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col items-center justify-center p-6">
        <Card className="w-full max-w-md">
          <div className="text-center mb-8">
            <div className="bg-indigo-100 w-16 h-16 rounded-2xl flex items-center justify-center text-indigo-600 mx-auto mb-4">
              <TrendingUp size={32} />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">{authMode === 'login' ? 'Welcome Back' : 'Create Account'}</h2>
            <p className="text-gray-500 mt-1">Start your journey to job readiness</p>
          </div>

          <form onSubmit={handleAuth} className="space-y-4">
            {authMode === 'signup' && (
              <Input label="Full Name" placeholder="John Doe" value={name} onChange={(e: any) => setName(e.target.value)} required />
            )}
            <Input label="Email Address" type="email" placeholder="john@example.com" value={email} onChange={(e: any) => setEmail(e.target.value)} required />
            <Input label="Password" type="password" placeholder="••••••••" value={password} onChange={(e: any) => setPassword(e.target.value)} required />
            
            <Button type="submit" disabled={loading} className="w-full py-3">
              {loading ? 'Processing...' : (authMode === 'login' ? 'Sign In' : 'Create Account')}
            </Button>
          </form>

          <div className="relative py-6">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-100"></div></div>
            <div className="relative flex justify-center text-xs uppercase"><span className="bg-white px-2 text-gray-400">Or continue with</span></div>
          </div>

          <Button variant="secondary" onClick={() => alert("Google Login would be implemented here with OAuth")} className="w-full py-3">
            <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="Google" className="w-5 h-5" />
            Google
          </Button>

          <div className="mt-6 text-center">
            <button 
              onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
              className="text-sm text-indigo-600 font-medium hover:underline"
            >
              {authMode === 'login' ? "Don't have an account? Sign Up" : "Already have an account? Sign In"}
            </button>
          </div>
        </Card>
      </div>
    );
  }

  const Layout = ({ children, title }: any) => (
    <div className="min-h-screen bg-gray-50 pb-24">
      <header className="bg-white border-bottom border-gray-100 px-6 py-4 sticky top-0 z-10 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="bg-indigo-600 p-2 rounded-lg text-white">
            <TrendingUp size={20} />
          </div>
          <h1 className="font-bold text-lg text-gray-900">{title}</h1>
        </div>
        <button onClick={() => setView('profile')} className="w-10 h-10 rounded-full bg-gray-100 flex items-center justify-center text-gray-600">
          <UserIcon size={20} />
        </button>
      </header>

      <main className="p-6 max-w-2xl mx-auto">
        {children}
      </main>

      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 px-6 py-3 flex justify-around items-center z-20">
        <button onClick={() => setView('dashboard')} className={`flex flex-col items-center gap-1 ${view === 'dashboard' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <LayoutDashboard size={24} />
          <span className="text-[10px] font-medium">Home</span>
        </button>
        <button onClick={() => setView('upload')} className={`flex flex-col items-center gap-1 ${view === 'upload' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <Plus size={24} />
          <span className="text-[10px] font-medium">Analyze</span>
        </button>
        <button onClick={() => setView('history')} className={`flex flex-col items-center gap-1 ${view === 'history' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <History size={24} />
          <span className="text-[10px] font-medium">History</span>
        </button>
        <button onClick={() => setView('profile')} className={`flex flex-col items-center gap-1 ${view === 'profile' ? 'text-indigo-600' : 'text-gray-400'}`}>
          <UserIcon size={24} />
          <span className="text-[10px] font-medium">Profile</span>
        </button>
      </nav>
    </div>
  );

  if (view === 'dashboard') {
    const latestAnalysis = history[0]?.analysis_json;
    const readinessScore = latestAnalysis?.resumeScore || 0;
    
    return (
      <Layout title="Dashboard">
        <div className="space-y-6">
          <div className="bg-indigo-600 rounded-3xl p-6 text-white shadow-lg shadow-indigo-200">
            <div className="flex justify-between items-start mb-4">
              <div>
                <p className="text-indigo-100 text-sm">Welcome back,</p>
                <h2 className="text-2xl font-bold">{user?.name}</h2>
              </div>
              <div className="bg-white/20 p-2 rounded-xl">
                <Award size={24} />
              </div>
            </div>
            <div className="flex items-end justify-between">
              <div>
                <p className="text-indigo-100 text-xs uppercase tracking-wider font-semibold mb-1">Job Readiness Score</p>
                <div className="text-4xl font-bold">{readinessScore}%</div>
              </div>
              <div className="w-24 h-12">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={[{v: readinessScore}]}>
                    <Bar dataKey="v" fill="#fff" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <Card className="flex flex-col items-center text-center p-4">
              <div className="bg-emerald-50 text-emerald-600 p-3 rounded-2xl mb-3">
                <CheckCircle2 size={24} />
              </div>
              <div className="text-xl font-bold text-gray-900">{latestAnalysis?.matchingSkills.length || 0}</div>
              <p className="text-xs text-gray-500">Matching Skills</p>
            </Card>
            <Card className="flex flex-col items-center text-center p-4">
              <div className="bg-amber-50 text-amber-600 p-3 rounded-2xl mb-3">
                <AlertCircle size={24} />
              </div>
              <div className="text-xl font-bold text-gray-900">{latestAnalysis?.missingSkills.length || 0}</div>
              <p className="text-xs text-gray-500">Skills to Learn</p>
            </Card>
          </div>

          <section>
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-bold text-gray-900">Learning Progress</h3>
              <button className="text-indigo-600 text-sm font-medium">View All</button>
            </div>
            <div className="space-y-3">
              {progress.length > 0 ? progress.slice(0, 3).map((p, i) => (
                <Card key={i} className="p-4 flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="bg-indigo-50 text-indigo-600 p-2 rounded-lg">
                      <BookOpen size={18} />
                    </div>
                    <div>
                      <p className="font-semibold text-sm text-gray-900">{p.skill_name}</p>
                      <p className="text-xs text-gray-500">{p.status}</p>
                    </div>
                  </div>
                  <ChevronRight size={16} className="text-gray-300" />
                </Card>
              )) : (
                <div className="text-center py-8 text-gray-400">
                  <p>No skills tracked yet. Start an analysis!</p>
                </div>
              )}
            </div>
          </section>

          <Button onClick={() => setView('upload')} className="w-full py-4 rounded-2xl">
            Start New Analysis <ArrowRight size={20} />
          </Button>
        </div>
      </Layout>
    );
  }

  if (view === 'upload') {
    return (
      <Layout title="Upload Resume">
        <div className="space-y-6">
          <div className="text-center py-8">
            <h2 className="text-xl font-bold text-gray-900">How would you like to upload?</h2>
            <p className="text-gray-500 mt-1">We support PDF, DOCX, and Images</p>
          </div>

          <div className="grid gap-4">
            <label className="cursor-pointer">
              <input type="file" className="hidden" accept=".pdf,.docx" onChange={handleFileUpload} />
              <Card className="flex items-center gap-4 hover:border-indigo-200 hover:bg-indigo-50/30 transition-all">
                <div className="bg-indigo-100 text-indigo-600 p-4 rounded-2xl">
                  <FileText size={32} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Upload Document</h3>
                  <p className="text-sm text-gray-500">PDF or Word files</p>
                </div>
              </Card>
            </label>

            <label className="cursor-pointer">
              <input type="file" className="hidden" accept="image/*" capture="environment" onChange={handleFileUpload} />
              <Card className="flex items-center gap-4 hover:border-indigo-200 hover:bg-indigo-50/30 transition-all">
                <div className="bg-emerald-100 text-emerald-600 p-4 rounded-2xl">
                  <Camera size={32} />
                </div>
                <div>
                  <h3 className="font-bold text-gray-900">Scan / Upload Image</h3>
                  <p className="text-sm text-gray-500">Take a photo of your resume</p>
                </div>
              </Card>
            </label>
          </div>

          <div className="relative py-4">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200"></div></div>
            <div className="relative flex justify-center text-xs uppercase"><span className="bg-gray-50 px-2 text-gray-500">Or paste text</span></div>
          </div>

          <textarea 
            placeholder="Paste your resume text here..."
            className="w-full h-48 p-4 rounded-2xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none bg-white"
            value={resumeText}
            onChange={(e) => setResumeText(e.target.value)}
          />

          <Button 
            onClick={() => setView('job')} 
            disabled={!resumeText} 
            className="w-full py-4 rounded-2xl"
          >
            Continue to Job Role <ArrowRight size={20} />
          </Button>
        </div>
        {loading && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white p-8 rounded-3xl flex flex-col items-center gap-4">
              <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="font-bold text-gray-900">Parsing Resume...</p>
            </div>
          </div>
        )}
      </Layout>
    );
  }

  if (view === 'job') {
    const roles = ["Software Developer", "Data Analyst", "Web Developer", "AI Engineer", "Product Manager", "UI/UX Designer"];
    return (
      <Layout title="Target Job">
        <div className="space-y-6">
          <section>
            <h3 className="font-bold text-gray-900 mb-4">Select a Role</h3>
            <div className="grid grid-cols-2 gap-3">
              {roles.map(role => (
                <button 
                  key={role}
                  onClick={() => { setSelectedRole(role); setJobDescription(''); }}
                  className={`p-4 rounded-2xl border text-sm font-medium transition-all ${selectedRole === role ? 'bg-indigo-600 border-indigo-600 text-white shadow-md' : 'bg-white border-gray-100 text-gray-600 hover:border-indigo-200'}`}
                >
                  {role}
                </button>
              ))}
            </div>
          </section>

          <div className="relative py-4">
            <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-gray-200"></div></div>
            <div className="relative flex justify-center text-xs uppercase"><span className="bg-gray-50 px-2 text-gray-500">Or paste Job Description</span></div>
          </div>

          <textarea 
            placeholder="Paste the job description from LinkedIn, Indeed, etc..."
            className="w-full h-48 p-4 rounded-2xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none transition-all resize-none bg-white"
            value={jobDescription}
            onChange={(e) => { setJobDescription(e.target.value); setSelectedRole(''); }}
          />

          <Button 
            onClick={runAnalysis} 
            disabled={!selectedRole && !jobDescription} 
            className="w-full py-4 rounded-2xl"
          >
            {loading ? 'Analyzing...' : 'Analyze Skill Gap'} <TrendingUp size={20} />
          </Button>
        </div>
        {loading && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
            <div className="bg-white p-8 rounded-3xl flex flex-col items-center gap-4">
              <div className="w-12 h-12 border-4 border-indigo-600 border-t-transparent rounded-full animate-spin"></div>
              <p className="font-bold text-gray-900 text-center">AI is analyzing your skills...<br/><span className="text-xs text-gray-500 font-normal">This may take a few seconds</span></p>
            </div>
          </div>
        )}
      </Layout>
    );
  }

  if (view === 'result' && analysisResult) {
    const data = [
      { name: 'Match', value: analysisResult.matchPercentage },
      { name: 'Gap', value: 100 - analysisResult.matchPercentage },
    ];
    const COLORS = ['#4f46e5', '#f3f4f6'];

    return (
      <Layout title="Analysis Result">
        <div id="report-content" className="space-y-6">
          <Card className="text-center relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-indigo-600"></div>
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-2">Match Percentage</h3>
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    cx="50%"
                    cy="80%"
                    startAngle={180}
                    endAngle={0}
                    innerRadius={60}
                    outerRadius={80}
                    paddingAngle={0}
                    dataKey="value"
                  >
                    {data.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute bottom-10 left-1/2 -translate-x-1/2 text-4xl font-black text-gray-900">
                {analysisResult.matchPercentage}%
              </div>
            </div>
            <p className="text-sm text-gray-500 -mt-4">You are {analysisResult.matchPercentage >= 70 ? 'highly' : 'partially'} ready for this role!</p>
          </Card>

          <div className="grid grid-cols-2 gap-4">
            <Card className="p-4">
              <h4 className="text-xs font-bold text-emerald-600 uppercase mb-3 flex items-center gap-1">
                <CheckCircle2 size={14} /> Strengths
              </h4>
              <ul className="space-y-2">
                {analysisResult.matchingSkills.slice(0, 5).map(s => (
                  <li key={s} className="text-xs font-medium text-gray-700 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-emerald-400"></div> {s}
                  </li>
                ))}
              </ul>
            </Card>
            <Card className="p-4">
              <h4 className="text-xs font-bold text-amber-600 uppercase mb-3 flex items-center gap-1">
                <AlertCircle size={14} /> Skill Gaps
              </h4>
              <ul className="space-y-2">
                {analysisResult.missingSkills.slice(0, 5).map(s => (
                  <li key={s} className="text-xs font-medium text-gray-700 flex items-center gap-2">
                    <div className="w-1.5 h-1.5 rounded-full bg-amber-400"></div> {s}
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <section>
            <h3 className="font-bold text-gray-900 mb-4">Recommended Courses</h3>
            <div className="space-y-4">
              {analysisResult.recommendations.map((rec, i) => (
                <Card key={i} className="p-4">
                  <div className="flex justify-between items-start mb-2">
                    <span className="px-2 py-1 bg-indigo-50 text-indigo-600 text-[10px] font-bold rounded uppercase">{rec.skill}</span>
                    <span className="text-[10px] font-medium text-gray-400 flex items-center gap-1"><Clock size={10}/> {rec.estimatedTime}</span>
                  </div>
                  <h4 className="font-bold text-gray-900 text-sm mb-1">{rec.courseTitle}</h4>
                  <div className="flex items-center justify-between mt-3">
                    <div className="flex items-center gap-2">
                      <div className="w-6 h-6 rounded-full bg-gray-100 flex items-center justify-center text-[10px] font-bold text-gray-500">
                        {rec.platform[0]}
                      </div>
                      <span className="text-xs text-gray-500">{rec.platform} • {rec.difficulty}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button 
                        onClick={() => updateSkillProgress(rec.skill, 'Learning')}
                        className="p-1.5 text-indigo-600 hover:bg-indigo-50 rounded-lg"
                      >
                        <Plus size={16} />
                      </button>
                      <a href={rec.link} target="_blank" rel="noreferrer" className="p-1.5 text-gray-400 hover:text-indigo-600">
                        <ExternalLink size={16} />
                      </a>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
          </section>

          <section>
            <h3 className="font-bold text-gray-900 mb-4">Resume Improvement</h3>
            <Card className="bg-indigo-50 border-indigo-100">
              <ul className="space-y-3">
                {analysisResult.suggestions.map((s, i) => (
                  <li key={i} className="text-sm text-indigo-900 flex gap-3">
                    <div className="mt-1"><CheckCircle2 size={16} className="text-indigo-600" /></div>
                    {s}
                  </li>
                ))}
              </ul>
            </Card>
          </section>

          <div className="flex gap-3">
            <Button onClick={() => setView('roadmap')} className="flex-1 py-4">View Roadmap</Button>
            <Button onClick={downloadPDF} variant="secondary" className="px-6"><Download size={20} /></Button>
          </div>
        </div>
      </Layout>
    );
  }

  if (view === 'roadmap' && analysisResult) {
    return (
      <Layout title="Career Roadmap">
        <div className="space-y-8 py-4">
          <div className="relative">
            <div className="absolute left-6 top-0 bottom-0 w-0.5 bg-indigo-100"></div>
            <div className="space-y-12">
              {analysisResult.roadmap.map((step, i) => (
                <div key={i} className="relative flex gap-6">
                  <div className="z-10 w-12 h-12 rounded-2xl bg-indigo-600 text-white flex items-center justify-center font-bold shadow-lg shadow-indigo-200">
                    {step.step}
                  </div>
                  <div className="flex-1 pt-1">
                    <h4 className="font-bold text-gray-900 mb-1">{step.title}</h4>
                    <p className="text-sm text-gray-500 leading-relaxed">{step.description}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <Card className="bg-emerald-50 border-emerald-100">
            <div className="flex gap-4">
              <div className="bg-emerald-600 text-white p-3 rounded-2xl h-fit">
                <Award size={24} />
              </div>
              <div>
                <h4 className="font-bold text-emerald-900">Job Ready!</h4>
                <p className="text-sm text-emerald-700">Complete these steps to significantly increase your chances of landing this role.</p>
              </div>
            </div>
          </Card>

          <Button onClick={() => setView('result')} variant="secondary" className="w-full py-4">Back to Analysis</Button>
        </div>
      </Layout>
    );
  }

  if (view === 'history') {
    return (
      <Layout title="Analysis History">
        <div className="space-y-4">
          {history.length > 0 ? history.map((item) => (
            <Card key={item.id} className="p-4 hover:border-indigo-200 transition-all cursor-pointer" onClick={() => { setAnalysisResult(item.analysis_json); setView('result'); }}>
              <div className="flex justify-between items-start mb-2">
                <h3 className="font-bold text-gray-900">{item.job_role}</h3>
                <span className="text-[10px] font-medium text-gray-400">{new Date(item.created_at).toLocaleDateString()}</span>
              </div>
              <div className="flex items-center gap-4">
                <div className="flex-1 bg-gray-100 h-2 rounded-full overflow-hidden">
                  <div className="bg-indigo-600 h-full" style={{ width: `${item.analysis_json.matchPercentage}%` }}></div>
                </div>
                <span className="text-xs font-bold text-indigo-600">{item.analysis_json.matchPercentage}%</span>
              </div>
            </Card>
          )) : (
            <div className="text-center py-20">
              <div className="bg-gray-100 w-16 h-16 rounded-3xl flex items-center justify-center text-gray-400 mx-auto mb-4">
                <History size={32} />
              </div>
              <h3 className="font-bold text-gray-900">No History Yet</h3>
              <p className="text-gray-500 text-sm mt-1">Your analyzed reports will appear here.</p>
              <Button onClick={() => setView('upload')} className="mt-6 mx-auto">Start Analysis</Button>
            </div>
          )}
        </div>
      </Layout>
    );
  }

  if (view === 'profile') {
    return (
      <Layout title="My Profile">
        <div className="space-y-6">
          <div className="text-center py-6">
            <div className="w-24 h-24 rounded-3xl bg-indigo-100 text-indigo-600 flex items-center justify-center mx-auto mb-4">
              <UserIcon size={48} />
            </div>
            <h2 className="text-2xl font-bold text-gray-900">{user?.name}</h2>
            <p className="text-gray-500">{user?.email}</p>
          </div>

          <Card className="space-y-4">
            <Input label="Education" value={user?.education || ''} placeholder="B.Tech Computer Science" readOnly />
            <Input label="Branch / Specialization" value={user?.branch || ''} placeholder="Information Technology" readOnly />
            <Input label="Career Interest" value={user?.career_interest || ''} placeholder="Full Stack Development" readOnly />
          </Card>

          <div className="space-y-3">
            <Button variant="secondary" className="w-full py-4 justify-start">
              <TrendingUp size={20} className="text-indigo-600" /> My Progress
            </Button>
            <Button variant="secondary" className="w-full py-4 justify-start">
              <Briefcase size={20} className="text-indigo-600" /> Saved Jobs
            </Button>
            <Button onClick={() => { setUser(null); setView('auth'); }} variant="danger" className="w-full py-4 justify-start">
              <LogOut size={20} /> Sign Out
            </Button>
          </div>
        </div>
      </Layout>
    );
  }

  return null;
}

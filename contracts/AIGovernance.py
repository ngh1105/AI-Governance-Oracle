# { "Depends": "py-genlayer:test" }

from genlayer import *
from dataclasses import dataclass
import datetime
import json
import typing

# ============================================================================
# Data Structures
# ============================================================================

@allow_storage
@dataclass
class Proposal:
    """Proposal structure stored on-chain"""
    title: str
    description: str
    submitter: Address
    timestamp: datetime.datetime
    status: str  # "evaluating", "evaluated"

@allow_storage
@dataclass
class Evaluation:
    """AI evaluation result for a proposal"""
    proposal_id: str
    impact_score: u8  # 0-100
    ethics_score: u8  # 0-100
    feasibility_score: u8  # 0-100
    reasoning: str  # AI-generated explanation
    timestamp: datetime.datetime

# ============================================================================
# Main Contract
# ============================================================================

class AIGovernanceOracle(gl.Contract):
    """
    AI Governance Oracle - Intelligent Contract for evaluating proposals
    using AI validators with Equivalence Principle consensus.
    """
    
    # Storage fields
    proposals: TreeMap[str, Proposal]
    evaluations: TreeMap[str, Evaluation]
    proposal_counter: u256
    
    def __init__(self):
        """Initialize the contract"""
        self.proposal_counter = u256(0)
    
    # ========================================================================
    # Proposal Management with Auto AI Evaluation
    # ========================================================================
    
    @gl.public.write
    def submit_proposal(self, title: str, description: str) -> str:
        """
        Submit a new proposal and automatically evaluate it with AI.
        
        Args:
            title: Proposal title
            description: Proposal description/details
            
        Returns:
            proposal_id: Unique identifier for the proposal
        """
        # Generate proposal ID
        proposal_id = f"prop_{self.proposal_counter}"
        
        # Create proposal with "evaluating" status
        proposal = Proposal(
            title=title,
            description=description,
            submitter=gl.message.sender_address,
            timestamp=datetime.datetime.now(),
            status="evaluating"
        )
        
        # Store proposal
        self.proposals[proposal_id] = proposal
        self.proposal_counter = self.proposal_counter + u256(1)
        
        # AUTOMATIC AI EVALUATION using Non-Comparative Principle
        try:
            evaluation = self._evaluate_proposal(proposal_id, title, description)
            
            # Store evaluation
            self.evaluations[proposal_id] = evaluation
            # Safe access to scores (handle both u8 and int)
            impact_val = evaluation.impact_score.as_int if hasattr(evaluation.impact_score, 'as_int') else evaluation.impact_score
            ethics_val = evaluation.ethics_score.as_int if hasattr(evaluation.ethics_score, 'as_int') else evaluation.ethics_score
            feasibility_val = evaluation.feasibility_score.as_int if hasattr(evaluation.feasibility_score, 'as_int') else evaluation.feasibility_score
            print(f"Evaluation stored for {proposal_id}: impact={impact_val}, ethics={ethics_val}, feasibility={feasibility_val}")
            
            # Update proposal status
            proposal.status = "evaluated"
            self.proposals[proposal_id] = proposal
            print(f"Proposal {proposal_id} status updated to: evaluated")
        except Exception as e:
            # If evaluation fails, keep status as "evaluating"
            # Log error for debugging
            print(f"Evaluation failed for {proposal_id}: {str(e)}")
            # User can retry later if needed
            pass
        
        return proposal_id
    
    def _evaluate_proposal(self, proposal_id: str, title: str, description: str) -> Evaluation:
        """
        Evaluate proposal using AI with Non-Comparative Equivalence Principle.
        This is called automatically when a proposal is submitted.
        """
        # Prepare input text for AI evaluation
        input_text = f"Title: {title}\n\nDescription: {description}"
        
        # Build full prompt for AI
        full_prompt = f"""Evaluate this proposal and provide a JSON response with exactly 4 fields:
1. impact_score: integer 0-100 (how significant is the proposal's impact?)
2. ethics_score: integer 0-100 (how ethical is the proposal?)
3. feasibility_score: integer 0-100 (how feasible is implementation?)
4. reasoning: text string with 150-600 words (detailed explanation)

Proposal:
{input_text}

IMPORTANT: Return ONLY valid JSON, no markdown, no code blocks, just the JSON object.
Example format:
{{"impact_score": 75, "ethics_score": 80, "feasibility_score": 65, "reasoning": "Your detailed explanation here..."}}"""
        
        # Use custom validator with run_nondet for flexible consensus
        # Leader executes the prompt
        def leader_fn():
            result = gl.nondet.exec_prompt(full_prompt)
            # Clean markdown code blocks if present
            cleaned = result.replace("```json", "").replace("```", "").strip()
            return cleaned
        
        # Validator checks if output meets criteria (flexible matching)
        def validator_fn(leader_result):
            # Check if leader result is valid
            if not isinstance(leader_result, gl.vm.Return):
                return False
            
            try:
                # Parse JSON from leader output
                output = leader_result.calldata
                eval_data = json.loads(output)
                
                # Validate scores
                impact = int(eval_data.get("impact_score", -1))
                ethics = int(eval_data.get("ethics_score", -1))
                feasibility = int(eval_data.get("feasibility_score", -1))
                reasoning = str(eval_data.get("reasoning", ""))
                
                # Check scores are in valid range
                if not (0 <= impact <= 100):
                    return False
                if not (0 <= ethics <= 100):
                    return False
                if not (0 <= feasibility <= 100):
                    return False
                
                # Check reasoning length (flexible range)
                word_count = len(reasoning.split())
                if word_count < 150 or word_count > 600:
                    return False
                
                # All checks passed - accept leader output
                return True
            except (json.JSONDecodeError, ValueError, KeyError):
                # Invalid JSON or missing fields - reject
                return False
        
        # Use run_nondet with flexible validator
        # run_nondet returns the result directly from leader_fn (string in our case)
        result_str = gl.vm.run_nondet(leader_fn, validator_fn)
        
        # Parse JSON result
        try:
            eval_data = json.loads(result_str)
        except json.JSONDecodeError:
            raise Exception("AI returned invalid JSON format")
        
        # Validate scores
        impact = int(eval_data.get("impact_score", 0))
        ethics = int(eval_data.get("ethics_score", 0))
        feasibility = int(eval_data.get("feasibility_score", 0))
        reasoning = str(eval_data.get("reasoning", ""))
        
        # Validate ranges
        if not (0 <= impact <= 100):
            raise Exception(f"Invalid impact_score: {impact}, must be 0-100")
        if not (0 <= ethics <= 100):
            raise Exception(f"Invalid ethics_score: {ethics}, must be 0-100")
        if not (0 <= feasibility <= 100):
            raise Exception(f"Invalid feasibility_score: {feasibility}, must be 0-100")
        
        # Validate reasoning length (more flexible range)
        word_count = len(reasoning.split())
        if word_count < 150:
            raise Exception(f"Reasoning too short: {word_count} words, minimum 150")
        if word_count > 600:
            raise Exception(f"Reasoning too long: {word_count} words, maximum 600")
        
        # Create evaluation result
        return Evaluation(
            proposal_id=proposal_id,
            impact_score=u8(impact),
            ethics_score=u8(ethics),
            feasibility_score=u8(feasibility),
            reasoning=reasoning,
            timestamp=datetime.datetime.now()
        )
    
    # ========================================================================
    # View Methods
    # ========================================================================
    
    @gl.public.view
    def get_proposal(self, proposal_id: str) -> dict:
        """
        Get proposal details.
        
        Args:
            proposal_id: ID of the proposal
            
        Returns:
            Proposal data as dictionary
        """
        if proposal_id not in self.proposals:
            raise Exception("Proposal not found")
        
        proposal = self.proposals[proposal_id]
        return {
            "title": proposal.title,
            "description": proposal.description,
            "submitter": str(proposal.submitter),
            "timestamp": proposal.timestamp.isoformat(),
            "status": proposal.status
        }
    
    @gl.public.view
    def get_evaluation(self, proposal_id: str) -> dict:
        """
        Get evaluation result for a proposal.
        
        Args:
            proposal_id: ID of the proposal
            
        Returns:
            Evaluation data as dictionary, or empty dict if not evaluated
        """
        if proposal_id not in self.evaluations:
            print(f"get_evaluation: {proposal_id} not found in evaluations")
            return {}
        
        eval_data = self.evaluations[proposal_id]
        print(f"get_evaluation: Found evaluation for {proposal_id}")
        
        try:
            # Safe access to scores (handle both u8 and int)
            impact_score = eval_data.impact_score.as_int if hasattr(eval_data.impact_score, 'as_int') else int(eval_data.impact_score)
            ethics_score = eval_data.ethics_score.as_int if hasattr(eval_data.ethics_score, 'as_int') else int(eval_data.ethics_score)
            feasibility_score = eval_data.feasibility_score.as_int if hasattr(eval_data.feasibility_score, 'as_int') else int(eval_data.feasibility_score)
            
            result = {
                "proposal_id": eval_data.proposal_id,
                "impact_score": impact_score,
                "ethics_score": ethics_score,
                "feasibility_score": feasibility_score,
                "reasoning": eval_data.reasoning,
                "timestamp": eval_data.timestamp.isoformat()
            }
            print(f"get_evaluation: Returning result for {proposal_id}")
            return result
        except Exception as e:
            print(f"get_evaluation error for {proposal_id}: {str(e)}")
            return {}
    
    @gl.public.view
    def get_total_proposals(self) -> int:
        """Get total number of proposals"""
        return self.proposal_counter
    
    @gl.public.view
    def get_proposal_ids(self) -> list[str]:
        """Get list of all proposal IDs"""
        # Convert TreeMap keys to list explicitly
        ids = []
        for key in self.proposals.keys():
            ids.append(key)
        return ids


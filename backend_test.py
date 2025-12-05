import requests
import sys
import json
from datetime import datetime

class NexusAITester:
    def __init__(self, base_url="https://ai-unlimited-6.preview.emergentagent.com"):
        self.base_url = base_url
        self.api_url = f"{base_url}/api"
        self.tests_run = 0
        self.tests_passed = 0
        self.conversation_id = None

    def run_test(self, name, method, endpoint, expected_status, data=None, headers=None):
        """Run a single API test"""
        url = f"{self.api_url}/{endpoint}"
        if headers is None:
            headers = {'Content-Type': 'application/json'}

        self.tests_run += 1
        print(f"\n🔍 Testing {name}...")
        print(f"   URL: {url}")
        
        try:
            if method == 'GET':
                response = requests.get(url, headers=headers, timeout=30)
            elif method == 'POST':
                response = requests.post(url, json=data, headers=headers, timeout=30)
            elif method == 'PUT':
                response = requests.put(url, json=data, headers=headers, timeout=30)
            elif method == 'DELETE':
                response = requests.delete(url, headers=headers, timeout=30)

            success = response.status_code == expected_status
            if success:
                self.tests_passed += 1
                print(f"✅ Passed - Status: {response.status_code}")
                try:
                    response_data = response.json()
                    print(f"   Response: {json.dumps(response_data, indent=2)[:200]}...")
                    return True, response_data
                except:
                    return True, {}
            else:
                print(f"❌ Failed - Expected {expected_status}, got {response.status_code}")
                try:
                    error_data = response.json()
                    print(f"   Error: {error_data}")
                except:
                    print(f"   Error: {response.text}")
                return False, {}

        except Exception as e:
            print(f"❌ Failed - Error: {str(e)}")
            return False, {}

    def test_api_root(self):
        """Test API root endpoint"""
        return self.run_test("API Root", "GET", "", 200)

    def test_get_models(self):
        """Test get available models"""
        success, response = self.run_test("Get Models", "GET", "models", 200)
        if success and 'models' in response:
            models = response['models']
            print(f"   Found {len(models)} models")
            for model in models[:3]:  # Show first 3 models
                print(f"   - {model.get('name', 'Unknown')} ({model.get('id', 'Unknown ID')})")
        return success

    def test_create_conversation(self):
        """Test creating a new conversation"""
        success, response = self.run_test(
            "Create Conversation",
            "POST",
            "conversations",
            200,
            data={"title": "Test Chat"}
        )
        if success and 'id' in response:
            self.conversation_id = response['id']
            print(f"   Created conversation ID: {self.conversation_id}")
        return success

    def test_get_conversations(self):
        """Test getting all conversations"""
        success, response = self.run_test("Get Conversations", "GET", "conversations", 200)
        if success and isinstance(response, list):
            print(f"   Found {len(response)} conversations")
        return success

    def test_get_conversation_by_id(self):
        """Test getting a specific conversation"""
        if not self.conversation_id:
            print("❌ Skipped - No conversation ID available")
            return False
        
        return self.run_test(
            "Get Conversation by ID",
            "GET",
            f"conversations/{self.conversation_id}",
            200
        )[0]

    def test_get_conversation_messages(self):
        """Test getting messages for a conversation"""
        if not self.conversation_id:
            print("❌ Skipped - No conversation ID available")
            return False
        
        success, response = self.run_test(
            "Get Conversation Messages",
            "GET",
            f"conversations/{self.conversation_id}/messages",
            200
        )
        if success and isinstance(response, list):
            print(f"   Found {len(response)} messages")
        return success

    def test_send_chat_message(self):
        """Test sending a chat message"""
        if not self.conversation_id:
            print("❌ Skipped - No conversation ID available")
            return False
        
        success, response = self.run_test(
            "Send Chat Message",
            "POST",
            "chat",
            200,
            data={
                "conversation_id": self.conversation_id,
                "message": "Hello, this is a test message. Please respond with 'Test successful'.",
                "model": "gpt-5.1"
            }
        )
        
        if success:
            if 'user_message' in response and 'assistant_message' in response:
                print("   ✅ Chat response structure is correct")
                assistant_content = response.get('assistant_message', {}).get('content', '')
                print(f"   AI Response: {assistant_content[:100]}...")
                return True
            else:
                print("   ❌ Chat response structure is incorrect")
                return False
        return False

    def test_update_conversation_title(self):
        """Test updating conversation title"""
        if not self.conversation_id:
            print("❌ Skipped - No conversation ID available")
            return False
        
        return self.run_test(
            "Update Conversation Title",
            "PUT",
            f"conversations/{self.conversation_id}/title",
            200,
            data={"title": "Updated Test Chat"}
        )[0]

    def test_delete_conversation(self):
        """Test deleting a conversation"""
        if not self.conversation_id:
            print("❌ Skipped - No conversation ID available")
            return False
        
        success = self.run_test(
            "Delete Conversation",
            "DELETE",
            f"conversations/{self.conversation_id}",
            200
        )[0]
        
        if success:
            self.conversation_id = None  # Reset for cleanup
        return success

def main():
    print("🚀 Starting Nexus AI Backend API Tests")
    print("=" * 50)
    
    tester = NexusAITester()
    
    # Test sequence
    tests = [
        ("API Root", tester.test_api_root),
        ("Get Models", tester.test_get_models),
        ("Create Conversation", tester.test_create_conversation),
        ("Get Conversations", tester.test_get_conversations),
        ("Get Conversation by ID", tester.test_get_conversation_by_id),
        ("Get Conversation Messages", tester.test_get_conversation_messages),
        ("Send Chat Message", tester.test_send_chat_message),
        ("Update Conversation Title", tester.test_update_conversation_title),
        ("Delete Conversation", tester.test_delete_conversation),
    ]
    
    for test_name, test_func in tests:
        try:
            test_func()
        except Exception as e:
            print(f"❌ {test_name} failed with exception: {str(e)}")
    
    # Print final results
    print("\n" + "=" * 50)
    print(f"📊 Final Results: {tester.tests_passed}/{tester.tests_run} tests passed")
    
    if tester.tests_passed == tester.tests_run:
        print("🎉 All tests passed!")
        return 0
    else:
        print(f"⚠️  {tester.tests_run - tester.tests_passed} tests failed")
        return 1

if __name__ == "__main__":
    sys.exit(main())